import { createServer } from 'node:http';
import { createApp } from './app.js';
import { assertRuntimeConfig, getConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { ensureDemoMatch, demoSimulator } from './services/simulator.js';
import { attachWebSocketServer } from './websocket/hub.js';

const config = getConfig();
assertRuntimeConfig(config);
await connectDatabase(config.mongoUri);
await ensureDemoMatch();

const app = createApp(config);
const server = createServer(app);
const websocketServer = attachWebSocketServer({ server });
await demoSimulator.start();
server.listen(config.port, () => {
  console.log(`Krikbuzz Live API listening on port ${config.port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  websocketServer.close();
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
