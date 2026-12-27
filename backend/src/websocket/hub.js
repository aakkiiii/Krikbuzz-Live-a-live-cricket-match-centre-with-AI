import { WebSocket, WebSocketServer } from 'ws';
import { Ball } from '../models/Ball.js';
import { Match } from '../models/Match.js';
import { matchEvents } from '../services/simulator.js';

function parseConnection(url) {
  const matchId = url.searchParams.get('matchId');
  const sinceRaw = url.searchParams.get('since') ?? '0';
  if (!matchId) return { error: 'matchId is required' };
  if (!/^\d+$/.test(sinceRaw)) return { error: 'since must be a non-negative integer' };
  const since = Number(sinceRaw);
  if (!Number.isSafeInteger(since)) return { error: 'since is outside the supported range' };
  return { matchId, since };
}

function sendBall(client, ball) {
  if (client.readyState !== WebSocket.OPEN) return;
  const payload = ball.toObject ? ball.toObject() : ball;
  client.send(JSON.stringify({ ...payload, type: 'ball' }));
}

function writeHttpError(socket, status, message) {
  if (socket.destroyed) return;
  socket.write(`HTTP/1.1 ${status} ${message}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
  socket.destroy();
}

export function attachWebSocketServer({
  server,
  MatchModel = Match,
  BallModel = Ball,
  eventEmitter = matchEvents,
  logger = console,
} = {}) {
  if (!server) throw new Error('An HTTP server is required');
  const wss = new WebSocketServer({ noServer: true, clientTracking: false });
  const clients = new Map();

  const onBall = (ball) => {
    for (const [socket, state] of clients) {
      if (state.matchId !== ball.matchId) continue;
      if (state.replaying) state.pending.push(ball);
      else if (ball.seq > state.lastSentSeq) {
        sendBall(socket, ball);
        state.lastSentSeq = ball.seq;
      }
    }
  };
  const onLeaderboard = (event) => {
    for (const [socket, state] of clients) {
      if (state.matchId !== event.matchId) continue;
      if (state.replaying) state.pendingMessages.push(event);
      else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
    }
  };
  const onChat = (event) => {
    for (const [socket, state] of clients) {
      if (state.matchId !== event.matchId) continue;
      if (state.replaying) state.pendingMessages.push(event);
      else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
    }
  };
  const onCommentary = (event) => {
    for (const [socket, state] of clients) {
      if (state.matchId !== event.matchId) continue;
      if (state.replaying) state.pendingMessages.push(event);
      else if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(event));
    }
  };
  eventEmitter.on('ball', onBall);
  eventEmitter.on('leaderboard', onLeaderboard);
  eventEmitter.on('chat', onChat);
  eventEmitter.on('commentary', onCommentary);

  wss.on('connection', (socket, state) => {
    clients.set(socket, state);
    socket.on('close', () => clients.delete(socket));
    socket.on('error', (error) => logger.warn('WebSocket client error:', error.message));

    void (async () => {
      try {
        const query = BallModel.find({ matchId: state.matchId, seq: { $gt: state.since } }).sort({ seq: 1 });
        const replay = await (query && typeof query.lean === 'function' ? query.lean() : query);
        for (const ball of replay) {
          if (socket.readyState !== WebSocket.OPEN) return;
          sendBall(socket, ball);
          state.lastSentSeq = Math.max(state.lastSentSeq, ball.seq);
        }

        state.pending.sort((left, right) => left.seq - right.seq);
        for (const ball of state.pending) {
          if (socket.readyState !== WebSocket.OPEN) return;
          if (ball.seq <= state.lastSentSeq) continue;
          sendBall(socket, ball);
          state.lastSentSeq = ball.seq;
        }
        state.pending = [];
        for (const event of state.pendingMessages) {
          if (socket.readyState !== WebSocket.OPEN) return;
          socket.send(JSON.stringify(event));
        }
        state.pendingMessages = [];
        state.replaying = false;
      } catch (error) {
        logger.error('WebSocket ball replay failed:', error);
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'error', error: 'Unable to replay match balls' }));
          socket.close(1011, 'Replay failed');
        }
      }
    })();
  });

  const onUpgrade = async (request, socket, head) => {
    const url = new URL(request.url, 'http://localhost');
    if (url.pathname !== '/ws') return;

    const parsed = parseConnection(url);
    if (parsed.error) return writeHttpError(socket, 400, 'Bad Request');
    try {
      const match = await MatchModel.findById(parsed.matchId);
      if (!match) return writeHttpError(socket, 404, 'Not Found');
      wss.handleUpgrade(request, socket, head, (websocket) => {
        wss.emit('connection', websocket, {
          matchId: parsed.matchId,
          since: parsed.since,
          lastSentSeq: parsed.since,
          replaying: true,
          pending: [],
          pendingMessages: [],
        });
      });
    } catch (error) {
      logger.error('WebSocket upgrade failed:', error);
      writeHttpError(socket, 500, 'Internal Server Error');
    }
  };
  server.on('upgrade', onUpgrade);

  return {
    wss,
    close() {
      server.off('upgrade', onUpgrade);
      eventEmitter.off('ball', onBall);
      eventEmitter.off('leaderboard', onLeaderboard);
      eventEmitter.off('chat', onChat);
      eventEmitter.off('commentary', onCommentary);
      for (const socket of clients.keys()) socket.close(1001, 'Server shutting down');
      clients.clear();
      wss.close();
    },
  };
}
