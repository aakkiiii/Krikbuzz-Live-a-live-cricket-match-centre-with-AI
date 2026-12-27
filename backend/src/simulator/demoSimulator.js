import { EventEmitter } from 'node:events';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { createBallService } from '../services/ballService.js';

export const matchEvents = new EventEmitter();
matchEvents.setMaxListeners(0);

export async function ensureDemoMatch(MatchModel = Match) {
  return MatchModel.findOneAndUpdate(
    { _id: 'demo' },
    {
      $setOnInsert: {
        _id: 'demo',
        title: 'Krikbuzz Demo Match',
        homeTeam: 'Harbor Hawks',
        awayTeam: 'Summit Strikers',
        battingTeam: 'Harbor Hawks',
        bowlingTeam: 'Summit Strikers',
        currentInnings: 1,
        status: 'live',
        lastBallSeq: 0,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

const batters = ['A. Opener', 'R. Captain', 'S. Finisher'];
const bowlers = ['M. Pace', 'K. Swing', 'D. Spin'];

export function createDemoSimulator({
  MatchModel = Match,
  BallModel = Ball,
  eventEmitter = matchEvents,
  intervalMs = 2500,
  random = Math.random,
  logger = console,
} = {}) {
  if (intervalMs > 3000 || intervalMs < 1) throw new Error('Simulator interval must be between 1 and 3000ms');
  const ballService = createBallService({ MatchModel, BallModel, onPersisted: (ball) => {
    eventEmitter.emit('ball', ball);
  } });
  let timer = null;
  let inFlight = false;
  let running = false;

  function scheduleNextTick() {
    if (!running) return;
    timer = setTimeout(async () => {
      timer = null;
      await tick();
      scheduleNextTick();
    }, intervalMs);
    timer.unref?.();
  }

  async function tick() {
    if (inFlight) return null;
    inFlight = true;
    try {
      const match = await MatchModel.findById('demo');
      if (!match) throw new Error('Demo match has not been initialized');
      const sample = random();
      const extraType = sample < 0.07 ? 'wide' : sample < 0.10 ? 'no-ball' : 'none';
      const runs = sample < 0.25 ? 0 : sample < 0.68 ? 1 : sample < 0.86 ? 2 : sample < 0.96 ? 4 : 6;
      const wicket = extraType === 'none' && sample > 0.985;
      const extraRuns = extraType === 'wide' ? 1 : extraType === 'no-ball' ? 1 : 0;
      const legalDeliveryCount = await BallModel.countDocuments({
        matchId: 'demo', innings: match.currentInnings, legal: true,
      });

      return await ballService.persistBall('demo', {
        innings: match.currentInnings,
        over: Math.floor(legalDeliveryCount / 6),
        delivery: (legalDeliveryCount % 6) + 1,
        batter: batters[Math.floor(random() * batters.length)],
        bowler: bowlers[Math.floor(random() * bowlers.length)],
        runs,
        extraRuns,
        extraType,
        wicket,
      });
    } catch (error) {
      logger.error('Demo simulator tick failed:', error);
      return null;
    } finally {
      inFlight = false;
    }
  }

  return {
    tick,
    start() {
      if (running) return false;
      running = true;
      scheduleNextTick();
      return true;
    },
    stop() {
      if (!running) return false;
      running = false;
      if (timer) clearTimeout(timer);
      timer = null;
      return true;
    },
    get running() { return running; },
  };
}

export const demoSimulator = createDemoSimulator();
