import { createServer } from 'node:http';
import { createApp } from './app.js';
import { assertRuntimeConfig, getConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { ensureDemoMatch, demoSimulator } from './services/simulator.js';
import { attachWebSocketServer } from './websocket/hub.js';
import { matchEvents } from './services/simulator.js';
import { predictionService } from './services/prediction.js';
import { createCommentaryBroadcaster } from './services/commentary.js';

const config = getConfig();
assertRuntimeConfig(config);
await connectDatabase(config.mongoUri);
await ensureDemoMatch();

const app = createApp(config);
const server = createServer(app);
const websocketServer = attachWebSocketServer({ server });
const stopCommentary = createCommentaryBroadcaster();
const publishSettledLeaderboard = async (ball, force = false) => {
  const settlement = await predictionService.settlePredictionsForBall(ball, force);
  if (settlement) {
    matchEvents.emit('leaderboard', {
      type: 'leaderboard',
      matchId: settlement.matchId,
      leaderboard: settlement.leaderboard,
    });
  }
};
const onBall = (ball) => void publishSettledLeaderboard(ball).catch((error) => console.error('Prediction settlement failed:', error));
const onInningsComplete = (ball) => void publishSettledLeaderboard(ball, true).catch((error) => console.error('Prediction settlement failed:', error));
matchEvents.on('ball', onBall);
matchEvents.on('inningsComplete', onInningsComplete);
await demoSimulator.start();
server.listen(config.port, '0.0.0.0', () => {
  console.log(`Krikbuzz Live API listening on port ${config.port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  websocketServer.close();
  matchEvents.off('ball', onBall);
  matchEvents.off('inningsComplete', onInningsComplete);
  stopCommentary();
  server.close(async (error) => {
    await demoSimulator.stop();
    await disconnectDatabase();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
