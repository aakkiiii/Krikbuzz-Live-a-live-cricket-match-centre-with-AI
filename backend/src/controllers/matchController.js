import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateScoreboard } from '../services/scoring.js';
import { demoSimulator } from '../services/simulator.js';

async function resolveQuery(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

function validSince(value) {
  if (value === undefined) return 0;
  if (!/^\d+$/.test(value)) return null;
  const sequence = Number(value);
  return Number.isSafeInteger(sequence) ? sequence : null;
}

export function createMatchController({ MatchModel = Match, BallModel = Ball, simulator = demoSimulator } = {}) {
  async function listMatches(req, res, next) {
    try {
      const matches = await resolveQuery(MatchModel.find({}));
      const result = await Promise.all(matches.map(async (match) => {
        const query = BallModel.find({ matchId: match._id, innings: match.currentInnings, cycle: match.cycle ?? 1 }).sort({ seq: 1 });
        const balls = await resolveQuery(query);
        return {
          id: String(match._id), title: match.title,
          homeTeam: match.homeTeam, awayTeam: match.awayTeam,
          battingTeam: match.battingTeam, bowlingTeam: match.bowlingTeam,
          status: match.status,
          currentInnings: match.currentInnings,
          cycle: match.cycle ?? 1,
          scoreboard: calculateScoreboard(balls, match.currentInnings, match.cycle ?? 1),
        };
      }));
      return res.json({ matches: result });
    } catch (error) {
      return next(error);
    }
  }

  async function getBalls(req, res, next) {
    try {
      const since = validSince(req.query.since);
      if (since === null) return res.status(400).json({ error: 'since must be a non-negative integer' });
      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });
      const query = BallModel.find({ matchId: req.params.matchId, seq: { $gt: since } }).sort({ seq: 1 });
      return res.json({ balls: await resolveQuery(query) });
    } catch (error) {
      return next(error);
    }
  }

  async function startSimulation(req, res, next) {
    try {
      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });
      if (String(match._id) !== 'demo') return res.status(400).json({ error: 'Only the demo match can be simulated' });
      await simulator.start();
      return res.json({ status: 'running' });
    } catch (error) {
      return next(error);
    }
  }

  return { listMatches, getBalls, startSimulation };
}
