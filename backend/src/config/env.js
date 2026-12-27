import 'dotenv/config';

export function getConfig(env = process.env) {
  const port = Number(env.PORT ?? 4000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535');
  }

  return {
    nodeEnv: env.NODE_ENV ?? 'development',
    port,
    mongoUri: env.MONGODB_URI,
    jwtSecret: env.JWT_SECRET,
    jwtExpiresIn: env.JWT_EXPIRES_IN ?? '7d',
    frontendOrigin: env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  };
}

export function assertRuntimeConfig(config) {
  if (!config.mongoUri) throw new Error('MONGODB_URI is required');
  if (!config.jwtSecret || config.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters');
  }
}
