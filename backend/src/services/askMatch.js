import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { aiService } from './ai.js';

export const INSUFFICIENT_MATCH_DATA = 'The available match data is insufficient to answer that question.';

export function classifyMatchQuestion(question) {
  const text = question.toLowerCase();
  if (/who\s+(?:has\s+)?(?:taken|took|got)\s+the most wickets|top wicket.?taker|leading wicket.?taker/.test(text)) return 'topWicketTaker';
  if (/how many wickets|number of wickets|wickets? (?:have |has )?fallen|current wicket count/.test(text)) return 'wickets';
  if (/run.?rate|scoring rate/.test(text)) return 'runRate';
  if (/(?:how many |what )?(?:runs? )?(?:were |was )?scored.*(?:last|previous|most recent) over|(?:last|previous|most recent) over.*runs?/.test(text)) return 'lastOver';
  if (/top scorer|most runs|leading scorer|highest scorer/.test(text)) return 'topScorer';
  return null;
}

function aggregateFirst(BallModel, pipeline) {
  return BallModel.aggregate(pipeline).then((rows) => rows[0] ?? null);
}

function fallbackAnswer(intent, facts) {
  if (intent === 'topScorer') return `${facts.name} is the top scorer with ${facts.runs} runs.`;
  if (intent === 'wickets') return `${facts.wickets} wicket${facts.wickets === 1 ? '' : 's'} have fallen in innings ${facts.innings}.`;
  if (intent === 'runRate') return `The current run rate is ${facts.runRate.toFixed(2)} runs per over.`;
  if (intent === 'lastOver') return `Over ${facts.over} has ${facts.runs} runs${facts.complete ? '' : ' so far'}.`;
  if (intent === 'topWicketTaker') return `${facts.name} has taken the most wickets with ${facts.wickets}.`;
  return INSUFFICIENT_MATCH_DATA;
}

export function createAskMatchService({ MatchModel = Match, BallModel = Ball, ai = aiService } = {}) {
  async function collectFacts(matchId, intent) {
    const match = await MatchModel.findById(matchId);
    if (!match) {
      const error = new Error('Match not found');
      error.status = 404;
      throw error;
    }
    const cycleFilter = { matchId, cycle: match.cycle ?? 1 };
    const inningsFilter = { ...cycleFilter, innings: match.currentInnings };

    if (intent === 'topScorer') {
      return aggregateFirst(BallModel, [
        { $match: { ...cycleFilter, runs: { $gt: 0 }, batter: { $type: 'string' } } },
        { $group: { _id: '$batter', runs: { $sum: '$runs' } } },
        { $sort: { runs: -1, _id: 1 } },
        { $limit: 1 },
      ]).then((row) => row ? { name: row._id, runs: row.runs } : null);
    }

    if (intent === 'topWicketTaker') {
      return aggregateFirst(BallModel, [
        { $match: { ...cycleFilter, wicket: true, bowler: { $type: 'string' } } },
        { $group: { _id: '$bowler', wickets: { $sum: 1 } } },
        { $sort: { wickets: -1, _id: 1 } },
        { $limit: 1 },
      ]).then((row) => row ? { name: row._id, wickets: row.wickets } : null);
    }

    if (intent === 'wickets' || intent === 'runRate') {
      const row = await aggregateFirst(BallModel, [
        { $match: inningsFilter },
        { $group: {
          _id: null,
          runs: { $sum: { $add: [{ $ifNull: ['$runs', 0] }, { $ifNull: ['$extraRuns', 0] }] } },
          legalBalls: { $sum: { $cond: [{ $eq: ['$legal', true] }, 1, 0] } },
          wickets: { $sum: { $cond: [{ $eq: ['$wicket', true] }, 1, 0] } },
        } },
      ]);
      const facts = row ?? { runs: 0, legalBalls: 0, wickets: 0 };
      if (intent === 'wickets') return { wickets: facts.wickets, innings: match.currentInnings };
      return {
        runs: facts.runs,
        legalBalls: facts.legalBalls,
        runRate: facts.legalBalls ? Number(((facts.runs * 6) / facts.legalBalls).toFixed(2)) : 0,
        innings: match.currentInnings,
      };
    }

    if (intent === 'lastOver') {
      return aggregateFirst(BallModel, [
        { $match: inningsFilter },
        { $group: {
          _id: '$over',
          runs: { $sum: { $add: [{ $ifNull: ['$runs', 0] }, { $ifNull: ['$extraRuns', 0] }] } },
          legalBalls: { $sum: { $cond: [{ $eq: ['$legal', true] }, 1, 0] } },
        } },
        { $sort: { _id: -1 } },
        { $limit: 1 },
      ]).then((row) => row ? {
        over: row._id + 1,
        runs: row.runs,
        legalBalls: row.legalBalls,
        complete: row.legalBalls >= 6,
        innings: match.currentInnings,
      } : null);
    }

    return null;
  }

  async function ask(matchId, question) {
    const intent = classifyMatchQuestion(question);
    if (!intent) return INSUFFICIENT_MATCH_DATA;
    const facts = await collectFacts(matchId, intent);
    if (!facts || (intent === 'topScorer' && facts.runs <= 0) || (intent === 'topWicketTaker' && facts.wickets <= 0)) {
      return INSUFFICIENT_MATCH_DATA;
    }
    const answer = await ai.formatMatchAnswer(question, facts);
    return answer ?? fallbackAnswer(intent, facts);
  }

  return { ask, collectFacts };
}

export const askMatchService = createAskMatchService();
