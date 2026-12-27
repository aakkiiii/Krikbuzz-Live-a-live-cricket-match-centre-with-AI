import { Router } from 'express';
import { createAuthenticate } from '../middleware/authenticate.js';
import { createChatController } from '../controllers/chatController.js';

export function createChatRouter({ jwtSecret = process.env.JWT_SECRET, ...dependencies } = {}) {
  const router = Router();
  const controller = createChatController(dependencies);
  const authenticate = createAuthenticate({ jwtSecret });
  router.post('/:matchId/chat', authenticate, controller.postChat);
  return router;
}
