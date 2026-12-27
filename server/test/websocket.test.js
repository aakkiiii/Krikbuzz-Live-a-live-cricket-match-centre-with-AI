import { once } from 'node:events';
import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { EventEmitter } from 'node:events';
import { attachWebSocketServer } from '../src/websocket/hub.js';

function makeQuery(valueOrPromise) {
  return {
    sort() { return this; },
    lean() { return Promise.resolve(valueOrPromise); },
  };
}

function ball(seq, matchId = 'demo') {
  return { matchId, seq, innings: 1, over: 0, delivery: seq, batter: 'A', bowler: 'B', runs: 1, extraRuns: 0, legal: true, wicket: false };
}

async function startHub({ history = [], replayPromise } = {}) {
  const server = createServer();
  const balls = [...history];
  const MatchModel = { findById: async (id) => id === 'demo' ? { _id: 'demo' } : null };
  const BallModel = {
    find({ matchId, seq }) {
      const found = balls.filter((item) => item.matchId === matchId && item.seq > seq.$gt).sort((a, b) => a.seq - b.seq);
      return makeQuery(replayPromise ?? found);
    },
  };
  const eventEmitter = new EventEmitter();
  const hub = attachWebSocketServer({ server, MatchModel, BallModel, eventEmitter });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  return {
    balls,
    eventEmitter,
    server,
    hub,
    url: `ws://127.0.0.1:${address.port}/ws?matchId=demo&since=`,
    async stop(sockets) {
      const openSockets = (Array.isArray(sockets) ? sockets : sockets ? [sockets] : [])
        .filter((socket) => socket.readyState === WebSocket.OPEN);
      const closeEvents = openSockets.map((socket) => once(socket, 'close'));
      for (const socket of openSockets) socket.close();
      await Promise.all(closeEvents);
      hub.close();
      await new Promise((resolve) => server.close(resolve));
    },
  };
}

function collect(socket, count) {
  return new Promise((resolve, reject) => {
    const messages = [];
    const timeout = setTimeout(() => reject(new Error('Timed out waiting for WebSocket messages')), 2000);
    socket.on('message', (data) => {
      messages.push(JSON.parse(data.toString()));
      if (messages.length === count) {
        clearTimeout(timeout);
        resolve(messages);
      }
    });
    socket.once('error', (error) => {
      clearTimeout(timeout);
      reject(error);
    });
  });
}

describe('WebSocket replay and live delivery', () => {
  it('sends stored balls in order before live balls produced during replay', async () => {
    let resolveReplay;
    const replayPromise = new Promise((resolve) => { resolveReplay = resolve; });
    const runtime = await startHub({ history: [ball(1), ball(2)], replayPromise });
    const socket = new WebSocket(`${runtime.url}0`);
    const messagesPromise = collect(socket, 3);
    try {
      await once(socket, 'open');
      runtime.eventEmitter.emit('ball', ball(3));
      resolveReplay([ball(1), ball(2)]);
      const messages = await messagesPromise;
      expect(messages.map((message) => [message.type, message.seq])).toEqual([
        ['ball', 1], ['ball', 2], ['ball', 3],
      ]);
    } finally {
      await runtime.stop(socket);
    }
  });

  it('replays only missed balls from the requested sequence on reconnect', async () => {
    const runtime = await startHub({ history: [ball(1), ball(2), ball(3)] });
    const socket = new WebSocket(`${runtime.url}2`);
    const messagesPromise = collect(socket, 1);
    try {
      await once(socket, 'open');
      const messages = await messagesPromise;
      expect(messages).toEqual([expect.objectContaining({ type: 'ball', seq: 3 })]);
    } finally {
      await runtime.stop(socket);
    }
  });

  it('isolates events by match subscription', async () => {
    const runtime = await startHub({ history: [] });
    const socket = new WebSocket(`${runtime.url}0`);
    let received = false;
    socket.on('message', () => { received = true; });
    try {
      await once(socket, 'open');
      runtime.eventEmitter.emit('ball', ball(1, 'another-match'));
      await new Promise((resolve) => setTimeout(resolve, 40));
      expect(socket.readyState).toBe(WebSocket.OPEN);
      expect(received).toBe(false);
    } finally {
      await runtime.stop(socket);
    }
  });

  it('delivers every replayed and generated ball in order to 50 simultaneous clients', async () => {
    let resolveReplay;
    const replayPromise = new Promise((resolve) => { resolveReplay = resolve; });
    const runtime = await startHub({ history: [ball(1), ball(2)], replayPromise });
    const sockets = Array.from({ length: 50 }, () => new WebSocket(`${runtime.url}0`));
    const messagePromises = sockets.map((socket) => collect(socket, 25));
    try {
      await Promise.all(sockets.map((socket) => once(socket, 'open')));
      for (let seq = 3; seq <= 22; seq += 1) runtime.eventEmitter.emit('ball', ball(seq));
      runtime.eventEmitter.emit('ball', ball(22));
      runtime.eventEmitter.emit('leaderboard', { type: 'leaderboard', matchId: 'demo', leaderboard: [] });
      runtime.eventEmitter.emit('chat', { type: 'chat', matchId: 'demo', message: { id: 'chat-1', text: 'great ball' } });
      runtime.eventEmitter.emit('commentary', { type: 'commentary', matchId: 'demo', seq: 22, commentary: 'Four runs.' });
      resolveReplay([ball(1), ball(2)]);
      const allMessages = await Promise.all(messagePromises);
      const expectedSequences = Array.from({ length: 22 }, (_, index) => index + 1);
      for (const messages of allMessages) {
        expect(messages.slice(0, 22).every((message) => message.type === 'ball')).toBe(true);
        expect(messages.slice(0, 22).map((message) => message.seq)).toEqual(expectedSequences);
        expect(messages[22]).toMatchObject({ type: 'leaderboard', matchId: 'demo' });
        expect(messages[23]).toMatchObject({ type: 'chat', matchId: 'demo', message: { id: 'chat-1' } });
        expect(messages[24]).toMatchObject({ type: 'commentary', matchId: 'demo', seq: 22 });
      }
    } finally {
      await runtime.stop(sockets);
    }
  });
});
