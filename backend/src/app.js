import express from 'express';
import cors from 'cors';
import { User } from './models/User.js';
import { createAuthRouter } from './routes/auth.js';
import { createMatchesRouter } from './routes/matches.js';
import { createPredictionsRouter } from './routes/predictions.js';
import { createChatRouter } from './routes/chat.js';
import { createAskRouter } from './routes/ask.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

export function createApp({
  UserModel = User,
  jwtSecret = process.env.JWT_SECRET,
  jwtExpiresIn = process.env.JWT_EXPIRES_IN ?? '7d',
  frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  MatchModel,
  BallModel,
  PredictionModel,
  ChatModel,
  moderator,
  chatRateLimiter,
  eventEmitter,
  askService,
  simulator,
} = {}) {
  if (!jwtSecret || jwtSecret.length < 32) throw new Error('JWT_SECRET must contain at least 32 characters');

  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: frontendOrigin }));
  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', createAuthRouter({ UserModel, jwtSecret, jwtExpiresIn }));
  app.use('/api/matches', createMatchesRouter({ MatchModel, BallModel, simulator, jwtSecret }));
  app.use('/api/matches', createPredictionsRouter({ UserModel, MatchModel, BallModel, PredictionModel, jwtSecret }));
  app.use('/api/matches', createChatRouter({ UserModel, MatchModel, ChatModel, jwtSecret, moderate: moderator, consumeRateLimit: chatRateLimiter, eventEmitter }));
  app.use('/api/matches', createAskRouter({ MatchModel, askService }));
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
