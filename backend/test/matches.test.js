import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { EventEmitter } from 'node:events';
import { createApp } from '../src/app.js';
import { createBallService } from '../src/services/ballService.js';
import { calculateScoreboard } from '../src/services/scoring.js';
import { createDemoSimulator } from '../src/services/simulator.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';
const demo = {
  _id: 'demo', title: 'Demo Match', homeTeam: 'Harbor Hawks', awayTeam: 'Summit Strikers',
  battingTeam: 'Harbor Hawks', bowlingTeam: 'Summit Strikers', currentInnings: 1,
  status: 'live', lastBallSeq: 0,
};

function query(value) {
  return {
    sort() { return this; },
    limit() { return this; },
    lean() { return Promise.resolve(value); },
    then(resolve, reject) { return Promise.resolve(value).then(resolve, reject); },
  };
}

function createStores(initialBalls = []) {
  const matches = new Map([['demo', { ...demo }]]);
  const balls = initialBalls.map((ball) => ({ ...ball }));
  const MatchModel = {
    async findById(id) { return matches.get(String(id)) ?? null; },
    find() { return query([...matches.values()]); },
    async findByIdAndUpdate(id, update) {
      const match = matches.get(String(id));
      if (!match) return null;
      match.lastBallSeq += update.$inc.lastBallSeq;
      return { lastBallSeq: match.lastBallSeq };
    },
    async findOneAndUpdate(filter, update) {
      const match = matches.get(String(filter._id));
      if (!match) return null;
      if (filter.cycle !== undefined && match.cycle !== filter.cycle) return null;
      if (filter.currentInnings !== undefined && match.currentInnings !== filter.currentInnings) return null;
      if (filter.simulatorLeaseOwner !== undefined && match.simulatorLeaseOwner !== filter.simulatorLeaseOwner) return null;
      if (filter.$or && match.simulatorLeaseOwner && match.simulatorLeaseOwner !== filter.$or[0].simulatorLeaseOwner) return null;
      Object.assign(match, update.$set ?? {});
      for (const [key, value] of Object.entries(update.$inc ?? {})) match[key] = (match[key] ?? 0) + value;
      return { ...match };
    },
    async updateOne(filter, update) {
      const match = matches.get(String(filter._id));
      if (match?.simulatorLeaseOwner === filter.simulatorLeaseOwner) Object.assign(match, update.$set);
    },
  };
  const BallModel = {
    create: async (input) => {
      const ball = { ...input, createdAt: new Date() };
      balls.push(ball);
      return ball;
    },
    find(filter) {
      let result = balls.filter((ball) => {
        if (filter.matchId && ball.matchId !== filter.matchId) return false;
        if (filter.cycle !== undefined && (ball.cycle ?? 1) !== filter.cycle) return false;
        if (filter.innings && ball.innings !== filter.innings) return false;
        if (filter.legal !== undefined && ball.legal !== filter.legal) return false;
        if (filter.seq?.$gt !== undefined && ball.seq <= filter.seq.$gt) return false;
        return true;
      });
      return {
        sort() { result = [...result].sort((a, b) => a.seq - b.seq); return this; },
        lean() { return Promise.resolve(result.map((ball) => ({ ...ball }))); },
        then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
      };
    },
    async countDocuments(filter) {
      return balls.filter((ball) => (
        ball.matchId === filter.matchId
        && (filter.cycle === undefined || (ball.cycle ?? 1) === filter.cycle)
        && ball.innings === filter.innings
        && (filter.legal === undefined || ball.legal === filter.legal)
        && (filter.wicket === undefined || ball.wicket === filter.wicket)
      )).length;
    },
  };
  return { MatchModel, BallModel, matches, balls };
}

describe('scoring', () => {
  it('counts only legal deliveries for overs and run rate', () => {
    const scoreboard = calculateScoreboard([
      { innings: 1, runs: 1, extraRuns: 0, legal: true, wicket: false },
      { innings: 1, runs: 0, extraRuns: 1, legal: false, wicket: false },
      { innings: 1, runs: 4, extraRuns: 0, legal: true, wicket: true },
    ]);
    expect(scoreboard).toEqual({ innings: 1, runs: 6, wickets: 1, legalBalls: 2, overs: '0.2', runRate: 18 });
  });
});

describe('match and ball APIs', () => {
  it('lists match scoreboard and replays balls after since in sequence order', async () => {
    const stores = createStores([
      { matchId: 'demo', seq: 2, innings: 1, runs: 4, extraRuns: 0, legal: true, wicket: false },
      { matchId: 'demo', seq: 1, innings: 1, runs: 1, extraRuns: 0, legal: true, wicket: false },
    ]);
    const app = createApp({ ...stores, jwtSecret: secret });
    const matchesResponse = await request(app).get('/api/matches').expect(200);
    expect(matchesResponse.body.matches[0]).toMatchObject({ id: 'demo', scoreboard: {
      innings: 1, runs: 5, wickets: 0, legalBalls: 2, overs: '0.2', runRate: 15,
    } });

    const replay = await request(app).get('/api/matches/demo/balls?since=1').expect(200);
    expect(replay.body.balls.map((ball) => ball.seq)).toEqual([2]);
    await request(app).get('/api/matches/demo/balls?since=-2').expect(400);
    await request(app).get('/api/matches/missing/balls').expect(404);
  });

  it('requires admin bearer auth for simulator control', async () => {
    const stores = createStores();
    let starts = 0;
    const simulator = { start: () => { starts += 1; } };
    const app = createApp({ ...stores, simulator, jwtSecret: secret });
    const fanToken = jwt.sign({ role: 'fan' }, secret, { subject: 'fan' });
    const adminToken = jwt.sign({ role: 'admin' }, secret, { subject: 'admin' });

    await request(app).post('/api/matches/demo/simulate').expect(401);
    await request(app).post('/api/matches/demo/simulate').set('Authorization', `Bearer ${fanToken}`).expect(403);
    await request(app).post('/api/matches/demo/simulate').set('Authorization', `Bearer ${adminToken}`).expect(200, { status: 'running' });
    expect(starts).toBe(1);
  });
});

describe('ball persistence and simulator', () => {
  it('allocates increasing unique sequences and emits only after persistence', async () => {
    const stores = createStores();
    const events = new EventEmitter();
    const emitted = [];
    events.on('ball', (ball) => {
      expect(stores.balls.some((stored) => stored.seq === ball.seq)).toBe(true);
      emitted.push(ball.seq);
    });
    const service = createBallService({ ...stores, onPersisted: (ball) => events.emit('ball', ball) });
    const base = { innings: 1, over: 0, delivery: 1, batter: 'A', bowler: 'B', runs: 1 };

    await Promise.all([
      service.persistBall('demo', base),
      service.persistBall('demo', base),
      service.persistBall('demo', { ...base, extraType: 'wide', extraRuns: 1 }),
    ]);
    expect(emitted).toEqual([1, 2, 3]);
    expect(stores.balls.find((ball) => ball.extraType === 'wide').legal).toBe(false);
  });

  it('keeps the demo simulator idempotent and generates a persisted ball on tick', async () => {
    const stores = createStores();
    const events = new EventEmitter();
    const received = [];
    events.on('ball', (ball) => received.push(ball));
    const simulator = createDemoSimulator({ ...stores, eventEmitter: events, random: () => 0.4, logger: { error() {} } });

    expect(await simulator.start()).toBe(true);
    expect(await simulator.start()).toBe(false);
    const contender = createDemoSimulator({ ...stores, eventEmitter: events, random: () => 0.4, logger: { error() {} } });
    expect(await contender.start()).toBe(false);
    await contender.stop();
    const ball = await simulator.tick();
    await simulator.stop();
    expect(ball).toMatchObject({ matchId: 'demo', seq: 1, innings: 1, runs: 1, legal: true });
    expect(received).toHaveLength(1);

    const restarted = createDemoSimulator({ ...stores, eventEmitter: events, random: () => 0.4, logger: { error() {} } });
    expect(await restarted.start()).toBe(true);
    const nextBall = await restarted.tick();
    await restarted.stop();
    expect(nextBall.seq).toBe(2);
  });

  it('reclaims an abandoned demo lease after its deadline without owner shutdown', async () => {
    let nowMs = 1_000;
    const match = { _id: 'demo', simulatorLeaseOwner: null, simulatorLeaseUntil: null };
    const MatchModel = {
      async findOneAndUpdate(filter, update) {
        const requestedOwner = filter.$or?.find((condition) => condition.simulatorLeaseOwner !== undefined)?.simulatorLeaseOwner;
        const expiry = filter.$or?.find((condition) => condition.simulatorLeaseUntil?.$lte)?.simulatorLeaseUntil.$lte;
        const currentOwner = match.simulatorLeaseOwner;
        const ownsLease = requestedOwner === currentOwner;
        const leaseAvailable = currentOwner == null || !match.simulatorLeaseUntil || match.simulatorLeaseUntil <= expiry;
        if (!ownsLease && !leaseAvailable) return null;
        Object.assign(match, update.$set ?? {});
        return { ...match };
      },
      async updateOne(filter, update) {
        if (match.simulatorLeaseOwner === filter.simulatorLeaseOwner) Object.assign(match, update.$set);
      },
    };
    const create = (ownerId) => createDemoSimulator({
      MatchModel,
      ownerId,
      clock: () => new Date(nowMs),
      leaseMs: 9000,
      logger: { error() {} },
    });
    const crashedOwner = create('crashed-owner');
    const replacement = create('replacement-owner');

    expect(await crashedOwner.start()).toBe(true);
    expect(await replacement.start()).toBe(false);
    nowMs += 9001;
    expect(await replacement.start()).toBe(true);
    expect(match.simulatorLeaseOwner).toBe('replacement-owner');

    await crashedOwner.stop();
    expect(match.simulatorLeaseOwner).toBe('replacement-owner');
    await replacement.stop();
    expect(match.simulatorLeaseOwner).toBeNull();
  });

  it('moves through innings and starts a fresh cycle without resetting global sequence', async () => {
    const history = Array.from({ length: 119 }, (_, index) => ({
      ...ballForCycle(index + 1, 2, 2), seq: index + 1,
    }));
    const stores = createStores(history);
    stores.matches.get('demo').lastBallSeq = 119;
    stores.matches.get('demo').cycle = 2;
    stores.matches.get('demo').currentInnings = 2;
    stores.matches.get('demo').battingTeam = 'Summit Strikers';
    stores.matches.get('demo').bowlingTeam = 'Harbor Hawks';
    const simulator = createDemoSimulator({ ...stores, maxOvers: 20, random: () => 0.4, logger: { error() {} } });

    const finalInningsBall = await simulator.tick();
    expect(finalInningsBall).toMatchObject({ seq: 120, cycle: 2, innings: 2 });
    expect(stores.matches.get('demo')).toMatchObject({ cycle: 3, currentInnings: 1, battingTeam: 'Harbor Hawks' });
    const nextCycleBall = await simulator.tick();
    expect(nextCycleBall).toMatchObject({ seq: 121, cycle: 3, innings: 1 });
  });

  it('generates wides, no-balls, legal balls, and wickets with delivery metadata', async () => {
    const stores = createStores();
    const samples = [
      0.01, 0.8, 0.9, 0.1,
      0.08, 0.4, 0.9, 0.2,
      0.4, 0.4, 0.01, 0.3, 0.4,
    ];
    const simulator = createDemoSimulator({
      ...stores,
      random: () => samples.shift(),
      logger: { error() {} },
    });

    const wide = await simulator.tick();
    const noBall = await simulator.tick();
    const wicket = await simulator.tick();
    expect(wide).toMatchObject({ seq: 1, extraType: 'wide', extraRuns: 1, legal: false, over: 0, delivery: 1 });
    expect(noBall).toMatchObject({ seq: 2, extraType: 'no-ball', extraRuns: 1, legal: false, over: 0, delivery: 1 });
    expect(wicket).toMatchObject({ seq: 3, extraType: 'none', legal: true, wicket: true, over: 0, delivery: 1 });
  });
});

function ballForCycle(seq, cycle, innings) {
  return { matchId: 'demo', seq, cycle, innings, runs: 0, extraRuns: 0, legal: true, wicket: false };
}
