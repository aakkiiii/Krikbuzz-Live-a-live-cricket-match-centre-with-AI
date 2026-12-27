import { Router } from 'express';
import { createAuthController } from '../controllers/authController.js';

export function createAuthRouter({ UserModel, jwtSecret, jwtExpiresIn = '7d' }) {
  const router = Router();
  const controller = createAuthController({ UserModel, jwtSecret, jwtExpiresIn });
  router.post('/signup', controller.signup);
  router.post('/login', controller.login);
  return router;
}
