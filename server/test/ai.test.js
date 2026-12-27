import { once } from 'node:events';
import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { createCommentaryBroadcaster } from '../src/services/commentary.js';
import { createAiService, fallbackCommentary } from '../src/services/ai.js';
import { createAskMatchService, INSUFFICIENT_MATCH_DATA } from '../src/services/askMatch.js';

function mockClient(answer) {
  let lastRequest;
  return {
    client: { models: { generateContent: async (input) => { lastRequest = input; return { text: JSON.stringify(answer) }; } } },
    getLastRequest: () => lastRequest,
  };
}

describe('ball commentary', () => {
  it('uses persisted delivery facts for generated commentary', async () => {
    const mock = mockClient({ commentary: 'A. Opener sends it over the rope for four.' });
    const ai = createAiService({ apiKey: '', client: mock.client, model: 'test-model' });
    const result = await ai.generateCommentary({ batter: 'A. Opener', bowler: 'M. Pace', runs: 4, extraRuns: 0, extraType: 'none', wicket: false, innings: 1, over: 0, delivery: 2 });
    expect(result).toEqual({ text: 'A. Opener sends it over the rope for four.', source: 'gemini' });
    expect(mock.getLastRequest().model).toBe('test-model');
  });

  it('returns a grounded fallback when Gemini is not configured or fails', async () => {
    const ai = createAiService({ apiKey: '' });
    await expect(ai.generateCommentary({ batter: 'A. Opener', bowler: 'M. Pace', runs: 6, wicket: false }))
      .resolves.toEqual({ text: 'Six! A. Opener clears the rope.', source: 'fallback' });
    expect(fallbackCommentary({ batter: 'R. Captain', bowler: 'K. Swing', runs: 0, wicket: true }))
      .toBe('Wicket! K. Swing removes R. Captain.');
  });

  it('rejects commentary that adds an unsupported statistic', async () => {
    const mock = mockClient({ commentary: 'A. Opener races to 99 runs.' });
    const ai = createAiService({ apiKey: '', client: mock.client });
    await expect(ai.generateCommentary({ batter: 'A. Opener', bowler: 'M. Pace', runs: 4, extraRuns: 0, wicket: false }))
      .resolves.toEqual({ text: 'Four! A. Opener finds the boundary.', source: 'fallback' });
  });

  it('does not wait for AI before the persisted ball is broadcast', async () => {
    let resolveAi;
    const aiPromise = new Promise((resolve) => { resolveAi = resolve; });
    const events = new EventEmitter();
    const delivered = [];
    let persisted = null;
    events.on('ball', (ball) => delivered.push(ball.seq));
    events.on('commentary', (event) => delivered.push(event.type));
    const stop = createCommentaryBroadcaster({
      eventEmitter: events,
      ai: { generateCommentary: () => aiPromise },
      BallModel: { updateOne: async (_filter, update) => { persisted = update.$set; } },
    });
    try {
      events.emit('ball', { matchId: 'demo', seq: 9, batter: 'A. Opener', runs: 1 });
      expect(delivered).toEqual([9]);
      resolveAi({ text: 'One to the total.', source: 'gemini' });
      await once(events, 'commentary');
      expect(persisted).toEqual({ commentary: 'One to the total.', commentarySource: 'gemini' });
      expect(delivered).toEqual([9, 'commentary']);
    } finally {
      stop();
    }
  });
});

function createAskService({ ai, rowsByGroup = {} } = {}) {
  const match = { _id: 'demo', cycle: 2, currentInnings: 2 };
  const BallModel = {
    aggregate: async (pipeline) => {
      const group = pipeline.find((stage) => stage.$group)?.$group;
      if (group?._id === '$batter') return rowsByGroup.batter ?? [{ _id: 'A. Opener', runs: 27 }];
      if (group?._id === '$bowler') return rowsByGroup.bowler ?? [{ _id: 'M. Pace', wickets: 3 }];
      if (group?._id === '$over') return rowsByGroup.over ?? [{ _id: 4, runs: 11, legalBalls: 6 }];
      return rowsByGroup.summary ?? [{ _id: null, runs: 43, legalBalls: 6, wickets: 2 }];
    },
  };
  return createAskMatchService({ MatchModel: { findById: async () => match }, BallModel, ai });
}

describe('Ask the Match grounding', () => {
  it('aggregates stored match data and gives only those facts to Gemini', async () => {
    let passedFacts;
    const service = createAskService({ ai: { formatMatchAnswer: async (_question, facts) => { passedFacts = facts; return 'A. Opener leads with 27 runs.'; } } });
    await expect(service.ask('demo', 'Who is the top scorer?')).resolves.toBe('A. Opener leads with 27 runs.');
    expect(passedFacts).toEqual({ name: 'A. Opener', runs: 27 });
  });

  it('falls back to exact stored facts if Gemini adds a statistic', async () => {
    const mock = mockClient({ answer: 'A. Opener leads with 99 runs.' });
    const ai = createAiService({ apiKey: '', client: mock.client });
    const service = createAskService({ ai });
    await expect(service.ask('demo', 'Who is the top scorer?')).resolves.toBe('A. Opener is the top scorer with 27 runs.');
  });

  it('does not call Gemini for an unrelated question and reports insufficient data', async () => {
    let calls = 0;
    const service = createAskService({ ai: { formatMatchAnswer: async () => { calls += 1; return 'invented'; } } });
    await expect(service.ask('demo', 'What is the weather?')).resolves.toBe(INSUFFICIENT_MATCH_DATA);
    expect(calls).toBe(0);
  });

  it('returns stored facts through the exact ask endpoint', async () => {
    const MatchModel = { findById: async (id) => id === 'demo' ? { _id: 'demo' } : null };
    const app = createApp({
      jwtSecret: 'test-secret-that-is-at-least-32-characters-long',
      MatchModel,
      askService: { ask: async () => 'The current run rate is 7.50 runs per over.' },
    });
    await request(app).post('/api/matches/demo/ask').send({ question: 'What is the current run rate?' })
      .expect(200, { answer: 'The current run rate is 7.50 runs per over.' });
    await request(app).post('/api/matches/demo/ask').send({ question: ' ' }).expect(400);
  });

  it('uses Mongo aggregation output for wickets, run rate, last over, and top wicket taker', async () => {
    const service = createAskService({ ai: { formatMatchAnswer: async (_question, facts) => JSON.stringify(facts) } });
    await expect(service.ask('demo', 'How many wickets have fallen?')).resolves.toContain('"wickets":2');
    await expect(service.ask('demo', 'What is the current run rate?')).resolves.toContain('"runRate":43');
    await expect(service.ask('demo', 'How many runs were scored in the last over?')).resolves.toContain('"over":5');
    await expect(service.ask('demo', 'Who took the most wickets?')).resolves.toContain('"name":"M. Pace"');
  });
});
