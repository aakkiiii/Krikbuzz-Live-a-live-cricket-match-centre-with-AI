import { Router } from 'express';
import { createAuthenticate } from '../middleware/authenticate.js';
import { createPredictionController } from '../controllers/predictionController.js';

export function createPredictionsRouter({ jwtSecret = process.env.JWT_SECRET, ...dependencies } = {}) {
  const router = Router();
  const controller = createPredictionController(dependencies);
  const authenticate = createAuthenticate({ jwtSecret });
  router.post('/:matchId/predictions', authenticate, controller.createPrediction);
  router.get('/:matchId/leaderboard', controller.getLeaderboard);
  return router;
}
