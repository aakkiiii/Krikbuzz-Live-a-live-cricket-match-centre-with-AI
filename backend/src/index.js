import { createServer } from 'node:http';
import { createApp } from './app.js';
import { assertRuntimeConfig, getConfig } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { ensureDemoMatch, demoSimulator } from './simulator/demoSimulator.js';

const config = getConfig();
assertRuntimeConfig(config);
await connectDatabase(config.mongoUri);
await ensureDemoMatch();
demoSimulator.start();

const app = createApp(config);
const server = createServer(app);
server.listen(config.port, () => {
  console.log(`Krikbuzz Live API listening on port ${config.port}`);
});

async function shutdown(signal) {
  console.log(`${signal} received; shutting down`);
  server.close(async (error) => {
    demoSimulator.stop();
    await disconnectDatabase();
    if (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });
}

process.once('SIGINT', () => void shutdown('SIGINT'));
process.once('SIGTERM', () => void shutdown('SIGTERM'));
