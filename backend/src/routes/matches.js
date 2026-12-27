import { Router } from 'express';
import { Match } from '../models/Match.js';
import { Ball } from '../models/Ball.js';
import { calculateScoreboard } from '../services/scoring.js';
import { createAuthenticate, requireRole } from '../middleware/authenticate.js';
import { demoSimulator } from '../simulator/demoSimulator.js';

async function resolveQuery(query) {
  return query && typeof query.lean === 'function' ? query.lean() : query;
}

function validSince(value) {
  if (value === undefined) return 0;
  if (!/^\d+$/.test(value)) return null;
  const sequence = Number(value);
  return Number.isSafeInteger(sequence) ? sequence : null;
}

export function createMatchesRouter({
  MatchModel = Match,
  BallModel = Ball,
  simulator = demoSimulator,
  jwtSecret = process.env.JWT_SECRET,
} = {}) {
  const router = Router();

  router.get('/', async (req, res, next) => {
    try {
      const matches = await resolveQuery(MatchModel.find({}));
      const result = await Promise.all(matches.map(async (match) => {
        const ballQuery = BallModel.find({ matchId: match._id, innings: match.currentInnings }).sort({ seq: 1 });
        const balls = await resolveQuery(ballQuery);
        return {
          id: String(match._id),
          title: match.title,
          homeTeam: match.homeTeam,
          awayTeam: match.awayTeam,
          battingTeam: match.battingTeam,
          bowlingTeam: match.bowlingTeam,
          status: match.status,
          scoreboard: calculateScoreboard(balls, match.currentInnings),
        };
      }));
      return res.json({ matches: result });
    } catch (error) {
      return next(error);
    }
  });

  router.get('/:matchId/balls', async (req, res, next) => {
    try {
      const since = validSince(req.query.since);
      if (since === null) return res.status(400).json({ error: 'since must be a non-negative integer' });
      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });

      const ballQuery = BallModel.find({ matchId: req.params.matchId, seq: { $gt: since } }).sort({ seq: 1 });
      const balls = await resolveQuery(ballQuery);
      return res.json({ balls });
    } catch (error) {
      return next(error);
    }
  });

  const authenticate = createAuthenticate({ jwtSecret });
  router.post('/:matchId/simulate', authenticate, requireRole('admin'), async (req, res, next) => {
    try {
      const match = await MatchModel.findById(req.params.matchId);
      if (!match) return res.status(404).json({ error: 'Match not found' });
      if (String(match._id) !== 'demo') return res.status(400).json({ error: 'Only the demo match can be simulated' });
      simulator.start();
      return res.json({ status: 'running' });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}
