import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 8000,
});

export async function getHealth(signal) {
  const { data } = await api.get('/health', { signal, timeout: 70000 });
  if (data?.status !== 'ok') {
    const error = new Error('The live match server is still starting');
    error.response = { status: 503 };
    throw error;
  }
  return data;
}

export async function getMatches(signal) {
  const { data } = await api.get('/matches', { signal });
  if (!Array.isArray(data?.matches)) {
    const error = new Error('The live match server returned an incomplete response');
    error.response = { status: 503 };
    throw error;
  }
  return data.matches;
}

export async function getBalls(matchId, since = 0, signal) {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/balls`, {
    params: { since }, signal,
  });
  if (!Array.isArray(data?.balls)) {
    const error = new Error('The live match server returned an incomplete replay');
    error.response = { status: 503 };
    throw error;
  }
  return data.balls;
}

export async function getLeaderboard(matchId, signal) {
  const { data } = await api.get(`/matches/${encodeURIComponent(matchId)}/leaderboard`, { signal });
  return data.leaderboard ?? [];
}

export async function postPrediction(matchId, prediction, token) {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/predictions`, prediction, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.prediction;
}

export async function postChat(matchId, text, token) {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/chat`, { text }, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.message;
}

export async function askMatch(matchId, question) {
  const { data } = await api.post(`/matches/${encodeURIComponent(matchId)}/ask`, { question });
  return data.answer;
}

export function getMatchSocketUrl(matchId, since) {
  const configured = import.meta.env.VITE_API_URL;
  const base = configured
    ? new URL(configured, window.location.origin)
    : new URL(window.location.origin);
  base.protocol = base.protocol === 'https:' ? 'wss:' : 'ws:';
  base.pathname = '/ws';
  base.search = new URLSearchParams({ matchId, since: String(since) }).toString();
  return base.toString();
}
