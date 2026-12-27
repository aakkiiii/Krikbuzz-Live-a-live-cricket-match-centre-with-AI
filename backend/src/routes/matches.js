import { Router } from 'express';
import { createAuthenticate, requireRole } from '../middleware/authenticate.js';
import { createMatchController } from '../controllers/matchController.js';

export function createMatchesRouter({
  MatchModel,
  BallModel,
  simulator,
  jwtSecret = process.env.JWT_SECRET,
} = {}) {
  const router = Router();
  const controller = createMatchController({ MatchModel, BallModel, simulator });
  router.get('/', controller.listMatches);
  router.get('/:matchId/balls', controller.getBalls);
  const authenticate = createAuthenticate({ jwtSecret });
  router.post('/:matchId/simulate', authenticate, requireRole('admin'), controller.startSimulation);
  return router;
}
