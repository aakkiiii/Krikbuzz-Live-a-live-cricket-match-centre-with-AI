import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createPredictionService, scorePrediction } from '../src/services/prediction.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';

function makeQuery(value) {
  let result = value;
  return {
    sort() { result = [...result].sort((a, b) => a.seq - b.seq); return this; },
    lean() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); },
  };
}

function createPredictionStores() {
  const match = {
    _id: 'demo', cycle: 1, currentInnings: 1,
    homeTeam: 'Harbor Hawks', awayTeam: 'Summit Strikers',
  };
  const balls = [];
  const predictions = [];
  const users = [
    { _id: 'fan-1', name: 'Ava' },
    { _id: 'fan-2', name: 'Ravi' },
    { _id: 'fan-3', name: 'Mia' },
  ];
  const MatchModel = { findById: async (id) => (id === 'demo' ? match : null) };
  const BallModel = {
    async exists(filter) {
      return balls.some((ball) => ball.matchId === filter.matchId && ball.cycle === filter.cycle && ball.innings === filter.innings && ball.over === filter.over);
    },
    find(filter) {
      return makeQuery(balls.filter((ball) => (
        ball.matchId === filter.matchId && ball.cycle === filter.cycle && ball.innings === filter.innings
        && (filter.over === undefined || ball.over === filter.over)
      )));
    },
    async countDocuments(filter) {
      return balls.filter((ball) => Object.entries(filter).every(([key, value]) => ball[key] === value)).length;
    },
  };
  const PredictionModel = {
    async findOne(filter) { return predictions.find((prediction) => Object.entries(filter).every(([key, value]) => prediction[key] === value)) ?? null; },
    async create(input) {
      if (predictions.some((item) => item.matchId === input.matchId && item.cycle === input.cycle && item.innings === input.innings && item.over === input.over && item.userId === input.userId)) {
        const error = new Error('duplicate'); error.code = 11000; throw error;
      }
      const prediction = { ...input, _id: `prediction-${predictions.length + 1}` };
      predictions.push(prediction);
      return prediction;
    },
    find(filter) { return makeQuery(predictions.filter((item) => Object.entries(filter).every(([key, value]) => item[key] === value))); },
    async updateOne(filter, update) {
      const prediction = predictions.find((item) => item._id === filter._id);
      if (prediction) Object.assign(prediction, update.$set);
    },
    async aggregate() {
      const groups = new Map();
      for (const item of predictions.filter((prediction) => prediction.matchId === 'demo')) {
        const row = groups.get(item.userId) ?? { _id: item.userId, points: 0, exactPredictions: 0, predictions: 0 };
        row.points += item.points;
        row.exactPredictions += item.status === 'correct' ? 1 : 0;
        row.predictions += 1;
        groups.set(item.userId, row);
      }
      return [...groups.values()].sort((left, right) => right.points - left.points || right.exactPredictions - left.exactPredictions);
    },
  };
  const UserModel = { find: () => makeQuery(users) };
  return { MatchModel, BallModel, PredictionModel, UserModel, balls, predictions, match };
}

describe('prediction scoring', () => {
  it('awards 10 for exact, 3 for adjacent, and 0 for wrong buckets', () => {
    expect(scorePrediction('6-10', 8)).toMatchObject({ status: 'correct', points: 10 });
    expect(scorePrediction('11+', 8)).toMatchObject({ status: 'adjacent', points: 3 });
    expect(scorePrediction('0-5', 12)).toMatchObject({ status: 'wrong', points: 0 });
  });
});

describe('prediction APIs', () => {
  it('accepts one authenticated prediction before an over starts and rejects duplicates', async () => {
    const stores = createPredictionStores();
    const app = createApp({ ...stores, jwtSecret: secret });
    const token = jwt.sign({ role: 'fan' }, secret, { subject: 'fan-1' });
    const payload = { innings: 1, over: 0, bucket: '6-10' };

    await request(app).post('/api/matches/demo/predictions').send(payload).expect(401);
    const created = await request(app).post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`).send(payload).expect(201);
    expect(created.body.prediction).toMatchObject({ over: 0, bucket: '6-10', status: 'pending' });
    await request(app).post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`).send(payload).expect(409);
    await request(app).post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`).send({ ...payload, bucket: '6–10' }).expect(400);
  });

  it('locks an over as soon as its first ball is persisted', async () => {
    const stores = createPredictionStores();
    stores.balls.push({ matchId: 'demo', cycle: 1, innings: 1, over: 0, seq: 1, legal: true });
    const app = createApp({ ...stores, jwtSecret: secret });
    const token = jwt.sign({ role: 'fan' }, secret, { subject: 'fan-1' });
    await request(app).post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${token}`)
      .send({ innings: 1, over: 0, bucket: '0-5' })
      .expect(409);
  });

  it('settles predictions at over end and returns an aggregated leaderboard', async () => {
    const stores = createPredictionStores();
    const app = createApp({ ...stores, jwtSecret: secret });
    const predictions = [
      ['fan-1', '6-10'],
      ['fan-2', '11+'],
      ['fan-3', '0-5'],
    ];
    for (const [userId, bucket] of predictions) {
      await stores.PredictionModel.create({
        matchId: 'demo', cycle: 1, innings: 1, over: 0, userId, bucket, status: 'pending', points: 0,
      });
    }
    for (let index = 1; index <= 6; index += 1) {
      stores.balls.push({ matchId: 'demo', cycle: 1, innings: 1, over: 0, seq: index, runs: index === 1 ? 4 : 1, extraRuns: 0, legal: true, wicket: false });
    }

    const service = createPredictionService(stores);
    const settled = await service.settleOver({ matchId: 'demo', cycle: 1, innings: 1, over: 0 });
    expect(settled.actualRuns).toBe(9);
    expect(stores.predictions.map((item) => item.points)).toEqual([10, 3, 3]);
    const response = await request(app).get('/api/matches/demo/leaderboard').expect(200);
    expect(response.body.leaderboard.map((entry) => [entry.name, entry.points])).toEqual([
      ['Ava', 10], ['Ravi', 3], ['Mia', 3],
    ]);
  });
});
