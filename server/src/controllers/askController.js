import { Match } from '../models/Match.js';
import { createAskMatchService } from '../services/askMatch.js';

export function createAskController({ MatchModel = Match, askService = createAskMatchService({ MatchModel }) } = {}) {
  async function ask(req, res, next) {
    try {
      const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
      if (!question || question.length > 500) {
        return res.status(400).json({ error: 'question must be between 1 and 500 characters' });
      }
      if (!await MatchModel.findById(req.params.matchId)) return res.status(404).json({ error: 'Match not found' });
      return res.json({ answer: await askService.ask(req.params.matchId, question) });
    } catch (error) {
      return next(error);
    }
  }

  return { ask };
}
