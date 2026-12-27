import { once } from 'node:events';
import { createServer } from 'node:http';
import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { EventEmitter } from 'node:events';
import { attachWebSocketServer } from '../src/websocket/server.js';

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
    async stop(socket) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.close();
        await once(socket, 'close');
      }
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
});
