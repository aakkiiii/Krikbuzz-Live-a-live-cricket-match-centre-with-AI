import { describe, expect, it } from 'vitest';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { EventEmitter } from 'node:events';
import { createApp } from '../src/app.js';
import { createChatRateLimiter } from '../src/controllers/chatController.js';
import { createChatModerator } from '../src/services/moderation.js';

const secret = 'test-secret-that-is-at-least-32-characters-long';

function createChatStores() {
  const match = { _id: 'demo', cycle: 1 };
  const user = { _id: 'fan-1', name: 'Ava' };
  const chats = [];
  const MatchModel = { findById: async (id) => id === 'demo' ? match : null };
  const UserModel = { findById: async (id) => id === 'fan-1' ? user : null };
  const ChatModel = {
    async create(input) {
      const chat = { ...input, _id: `chat-${chats.length + 1}`, createdAt: new Date() };
      chats.push(chat);
      return chat;
    },
  };
  return { MatchModel, UserModel, ChatModel, chats };
}

function appWithChat(stores, options = {}) {
  return createApp({ ...stores, jwtSecret: secret, ...options });
}

const fanToken = jwt.sign({ role: 'fan' }, secret, { subject: 'fan-1' });

describe('fan chat API', () => {
  it('validates, moderates, persists, then broadcasts an accepted message', async () => {
    const stores = createChatStores();
    const events = new EventEmitter();
    const received = [];
    events.on('chat', (event) => received.push(event));
    const app = appWithChat(stores, {
      eventEmitter: events,
      moderator: async () => ({ abusive: false }),
      chatRateLimiter: async () => true,
    });

    const response = await request(app).post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: '  Great shot!  ' })
      .expect(201);
    expect(response.body.message).toMatchObject({ userId: 'fan-1', userName: 'Ava', text: 'Great shot!', cycle: 1 });
    expect(stores.chats).toHaveLength(1);
    expect(received).toHaveLength(1);
    expect(received[0].message.text).toBe('Great shot!');
  });

  it('rejects abusive content with 422 without saving or broadcasting it', async () => {
    const stores = createChatStores();
    const events = new EventEmitter();
    let broadcastCount = 0;
    events.on('chat', () => { broadcastCount += 1; });
    const app = appWithChat(stores, {
      eventEmitter: events,
      moderator: async () => ({ abusive: true, reason: 'targeted abuse' }),
      chatRateLimiter: async () => true,
    });

    await request(app).post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'abusive message' })
      .expect(422);
    expect(stores.chats).toHaveLength(0);
    expect(broadcastCount).toBe(0);
  });

  it('blocks the sixth message in a ten-second window', async () => {
    const stores = createChatStores();
    let count = 0;
    let moderationCalls = 0;
    const app = appWithChat(stores, {
      moderator: async () => { moderationCalls += 1; return { abusive: false }; },
      chatRateLimiter: async () => { count += 1; return count <= 5; },
    });

    for (let index = 0; index < 5; index += 1) {
      await request(app).post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `message ${index}` })
        .expect(201);
    }
    const limited = await request(app).post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'message six' })
      .expect(429);
    expect(limited.body.retryAfterSeconds).toBe(10);
    expect(stores.chats).toHaveLength(5);
    expect(moderationCalls).toBe(5);
  });

  it('rejects empty and oversized chat input', async () => {
    const app = appWithChat(createChatStores(), { moderator: async () => ({ abusive: false }) });
    await request(app).post('/api/matches/demo/chat').set('Authorization', `Bearer ${fanToken}`).send({ text: ' ' }).expect(400);
    await request(app).post('/api/matches/demo/chat').set('Authorization', `Bearer ${fanToken}`).send({ text: 'x'.repeat(501) }).expect(400);
  });
});

describe('Gemini moderation adapter', () => {
  it('requests JSON moderation and parses the model decision', async () => {
    let requestOptions;
    const moderate = createChatModerator({
      apiKey: '',
      model: 'test-model',
      client: { models: { generateContent: async (options) => { requestOptions = options; return { text: '{"abusive":true,"reason":"slur"}' }; } } },
    });
    await expect(moderate('message text')).resolves.toEqual({ abusive: true, reason: 'slur' });
    expect(requestOptions.model).toBe('test-model');
    expect(requestOptions.config.responseMimeType).toBe('application/json');
  });

  it('fails closed when no Gemini API key is configured', async () => {
    const moderate = createChatModerator({ apiKey: '' });
    await expect(moderate('hello')).rejects.toMatchObject({ status: 503 });
  });
});

describe('Mongo-backed chat rate limiter', () => {
  it('allows five messages and resets after ten seconds', async () => {
    let now = new Date('2026-12-27T10:00:00Z');
    let startedAt = null;
    let count = 0;
    const UserModel = {
      async findOneAndUpdate(filter, pipeline) {
        const cutoff = filter.$or[1].chatWindowStartedAt.$lte;
        const currentWindowExpired = !startedAt || startedAt <= cutoff;
        if (!currentWindowExpired && count >= 5) return null;
        expect(pipeline[0].$set.chatWindowStartedAt.$cond[1]).toBeInstanceOf(Date);
        if (currentWindowExpired) {
          startedAt = now;
          count = 1;
        } else count += 1;
        return { _id: 'fan-1', chatWindowStartedAt: startedAt, chatWindowCount: count };
      },
    };
    const consume = createChatRateLimiter({ UserModel, clock: () => now });
    for (let index = 0; index < 5; index += 1) expect(await consume('fan-1')).toBe(true);
    expect(await consume('fan-1')).toBe(false);
    now = new Date(now.getTime() + 10000);
    expect(await consume('fan-1')).toBe(true);
  });
});
