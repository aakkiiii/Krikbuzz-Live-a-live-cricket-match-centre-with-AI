import { WebSocket } from 'ws';

const suppliedApiUrl = process.env.SMOKE_API_URL;
if (!suppliedApiUrl) throw new Error('Set SMOKE_API_URL to the deployed API origin, for example https://your-api.onrender.com/api');

const apiUrl = new URL(suppliedApiUrl);
apiUrl.pathname = `${apiUrl.pathname.replace(/\/$/, '')}/`;
const apiBase = apiUrl.toString().replace(/\/$/, '');
const check = (condition, message) => {
  if (!condition) throw new Error(message);
  console.log(`PASS ${message}`);
};

const healthResponse = await fetch(`${apiBase}/health`);
check(healthResponse.ok && (await healthResponse.json()).status === 'ok', 'health endpoint');

const matchResponse = await fetch(`${apiBase}/matches`);
check(matchResponse.ok, 'match listing');
const matches = (await matchResponse.json()).matches ?? [];
const demo = matches.find((match) => match.id === 'demo');
check(Boolean(demo), 'demo match is available');

const ballResponse = await fetch(`${apiBase}/matches/demo/balls?since=0`);
check(ballResponse.ok, 'ball replay endpoint');
const initialBalls = (await ballResponse.json()).balls ?? [];
let lastSeq = initialBalls.at(-1)?.seq ?? 0;
check(initialBalls.every((ball, index) => index === 0 || ball.seq > initialBalls[index - 1].seq), 'ball replay is sequence ordered');

const unauthorizedResponse = await fetch(`${apiBase}/matches/demo/chat`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ text: 'smoke check' }),
});
check(unauthorizedResponse.status === 401, 'protected API rejects missing bearer token');

if (process.env.SMOKE_EMAIL && process.env.SMOKE_PASSWORD) {
  const loginResponse = await fetch(`${apiBase}/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: process.env.SMOKE_EMAIL, password: process.env.SMOKE_PASSWORD }),
  });
  const login = await loginResponse.json();
  check(loginResponse.ok && typeof login.token === 'string', 'authentication login');
}

const socketUrl = new URL(apiBase);
socketUrl.protocol = socketUrl.protocol === 'https:' ? 'wss:' : 'ws:';
socketUrl.pathname = '/ws';
socketUrl.search = new URLSearchParams({ matchId: 'demo', since: String(lastSeq) }).toString();

await new Promise((resolve, reject) => {
  const socket = new WebSocket(socketUrl);
  const timeout = setTimeout(() => {
    socket.close();
    reject(new Error('No next ball arrived within 7 seconds'));
  }, 7000);
  socket.once('error', (error) => {
    clearTimeout(timeout);
    reject(error);
  });
  socket.on('message', (data) => {
    const message = JSON.parse(data.toString());
    if (message.type !== 'ball') return;
    if (!Number.isInteger(message.seq) || message.seq <= lastSeq) {
      clearTimeout(timeout);
      socket.close();
      reject(new Error('WebSocket delivered a duplicate or non-increasing sequence'));
      return;
    }
    lastSeq = message.seq;
    clearTimeout(timeout);
    socket.close();
    resolve();
  });
});
check(true, 'WebSocket delivers the next increasing ball');
