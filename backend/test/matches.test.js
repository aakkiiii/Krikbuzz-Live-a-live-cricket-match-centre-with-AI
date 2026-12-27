import { describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { EventEmitter } from 'node:events';
import { createApp } from '../src/app.js';
import { createBallService } from '../src/services/ballService.js';
import { calculateScoreboard } from '../src/services/scoring.js';
import { createDemoSimulator } from '../src/simulator/demoSimulator.js';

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
      return balls.filter((ball) => ball.matchId === filter.matchId && ball.innings === filter.innings && ball.legal === filter.legal).length;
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
    expect(emitted.sort((a, b) => a - b)).toEqual([1, 2, 3]);
    expect(stores.balls.find((ball) => ball.extraType === 'wide').legal).toBe(false);
  });

  it('keeps the demo simulator idempotent and generates a persisted ball on tick', async () => {
    const stores = createStores();
    const events = new EventEmitter();
    const received = [];
    events.on('ball', (ball) => received.push(ball));
    const simulator = createDemoSimulator({ ...stores, eventEmitter: events, random: () => 0.4, logger: { error() {} } });

    expect(simulator.start()).toBe(true);
    expect(simulator.start()).toBe(false);
    const ball = await simulator.tick();
    simulator.stop();
    expect(ball).toMatchObject({ matchId: 'demo', seq: 1, innings: 1, runs: 1, legal: true });
    expect(received).toHaveLength(1);
  });
});
