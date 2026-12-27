import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { createBallService } from './ballService.js';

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
        cycle: 1,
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
  intervalMs = 2000,
  leaseMs = 10000,
  maxOvers = 20,
  maxWickets = 10,
  random = Math.random,
  clock = () => new Date(),
  ownerId = randomUUID(),
  logger = console,
} = {}) {
  if (intervalMs > 3000 || intervalMs < 1) throw new Error('Simulator interval must be between 1 and 3000ms');
  if (leaseMs < intervalMs * 2) throw new Error('Simulator lease must outlast at least two tick intervals');
  const ballService = createBallService({ MatchModel, BallModel, onPersisted: (ball) => {
    eventEmitter.emit('ball', ball);
  } });
  let timer = null;
  let leaseTimer = null;
  let retryTimer = null;
  let inFlight = false;
  let running = false;
  let startPromise = null;
  let simulatorApi;

  async function acquireLease() {
    const now = clock();
    const query = MatchModel.findOneAndUpdate(
      {
        _id: 'demo',
        $or: [
          { simulatorLeaseOwner: ownerId },
          { simulatorLeaseUntil: null },
          { simulatorLeaseUntil: { $exists: false } },
          { simulatorLeaseUntil: { $lte: now } },
        ],
      },
      { $set: { simulatorLeaseOwner: ownerId, simulatorLeaseUntil: new Date(now.getTime() + leaseMs) } },
      { new: true },
    );
    return Boolean(await query);
  }

  async function refreshLease() {
    if (!running) return;
    const now = clock();
    const query = MatchModel.findOneAndUpdate(
      { _id: 'demo', simulatorLeaseOwner: ownerId },
      { $set: { simulatorLeaseUntil: new Date(now.getTime() + leaseMs) } },
      { new: true },
    );
    if (await query) return;
    logger.error('Demo simulator lost its database lease; stopping this instance');
    running = false;
    clearTimeout(timer);
    timer = null;
    clearInterval(leaseTimer);
    leaseTimer = null;
  }

  async function releaseLease() {
    if (!MatchModel.updateOne) return;
    await MatchModel.updateOne(
      { _id: 'demo', simulatorLeaseOwner: ownerId },
      { $set: { simulatorLeaseOwner: null, simulatorLeaseUntil: null } },
    );
  }

  function scheduleLeaseRetry() {
    if (retryTimer || running) return;
    retryTimer = setTimeout(() => {
      retryTimer = null;
      void simulatorApi.start().catch((error) => logger.error('Simulator lease retry failed:', error));
    }, Math.min(3000, Math.max(1000, Math.floor(leaseMs / 3))));
    retryTimer.unref?.();
  }

  function scheduleNextTick(delayMs = intervalMs) {
    if (!running) return;
    timer = setTimeout(async () => {
      timer = null;
      const startedAt = Date.now();
      await tick();
      scheduleNextTick(Math.max(0, intervalMs - (Date.now() - startedAt)));
    }, delayMs);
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
      const runSample = random();
      const runs = runSample < 0.25 ? 0 : runSample < 0.68 ? 1 : runSample < 0.86 ? 2 : runSample < 0.96 ? 4 : 6;
      const wicket = extraType === 'none' && random() < 0.04;
      const extraRuns = extraType === 'wide' ? 1 : extraType === 'no-ball' ? 1 : 0;
      const legalDeliveryCount = await BallModel.countDocuments({
        matchId: 'demo', cycle: match.cycle ?? 1, innings: match.currentInnings, legal: true,
      });
      const wicketCount = await BallModel.countDocuments({
        matchId: 'demo', cycle: match.cycle ?? 1, innings: match.currentInnings, wicket: true,
      });

      const ball = await ballService.persistBall('demo', {
        cycle: match.cycle ?? 1,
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
      const inningsComplete = legalDeliveryCount + (ball.legal ? 1 : 0) >= maxOvers * 6
        || wicketCount + (ball.wicket ? 1 : 0) >= maxWickets;
      if (inningsComplete) {
        if (match.currentInnings === 1) {
          await MatchModel.findOneAndUpdate(
            { _id: 'demo', cycle: match.cycle ?? 1, currentInnings: 1 },
            { $set: { currentInnings: 2, battingTeam: match.bowlingTeam, bowlingTeam: match.battingTeam } },
            { new: true },
          );
        } else {
          await MatchModel.findOneAndUpdate(
            { _id: 'demo', cycle: match.cycle ?? 1, currentInnings: 2 },
            { $set: { currentInnings: 1, battingTeam: match.homeTeam, bowlingTeam: match.awayTeam }, $inc: { cycle: 1 } },
            { new: true },
          );
        }
        eventEmitter.emit('inningsComplete', ball);
      }
      return ball;
    } catch (error) {
      logger.error('Demo simulator tick failed:', error);
      return null;
    } finally {
      inFlight = false;
    }
  }

  simulatorApi = {
    tick,
    async start() {
      if (running) return false;
      if (startPromise) return startPromise;
      startPromise = (async () => {
        if (!await acquireLease()) {
          scheduleLeaseRetry();
          return false;
        }
        running = true;
        scheduleNextTick();
        leaseTimer = setInterval(() => void refreshLease().catch((error) => logger.error('Simulator lease renewal failed:', error)), Math.max(1000, Math.floor(leaseMs / 3)));
        leaseTimer.unref?.();
        return true;
      })();
      try {
        return await startPromise;
      } finally {
        startPromise = null;
      }
    },
    async stop() {
      if (startPromise) await startPromise;
      if (!running) {
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = null;
        return false;
      }
      running = false;
      if (timer) clearTimeout(timer);
      if (leaseTimer) clearInterval(leaseTimer);
      if (retryTimer) clearTimeout(retryTimer);
      timer = null;
      leaseTimer = null;
      retryTimer = null;
      await releaseLease();
      return true;
    },
    get running() { return running; },
  };
  return simulatorApi;
}

export const demoSimulator = createDemoSimulator();
