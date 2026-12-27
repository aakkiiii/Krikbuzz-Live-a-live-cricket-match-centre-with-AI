import { Router } from 'express';
import { createAskController } from '../controllers/askController.js';

export function createAskRouter(dependencies = {}) {
  const router = Router();
  const controller = createAskController(dependencies);
  router.post('/:matchId/ask', controller.ask);
  return router;
}
