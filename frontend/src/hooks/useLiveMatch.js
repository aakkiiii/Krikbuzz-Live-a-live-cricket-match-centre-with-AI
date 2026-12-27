import { useEffect, useMemo, useRef, useState } from 'react';
import { getBalls, getHealth, getLeaderboard, getMatchSocketUrl, getMatches } from '../services/matchApi.js';
import { retryRequest } from '../services/retryRequest.js';

function mergeBySequence(previous, incoming) {
  const bySequence = new Map(previous.map((ball) => [ball.seq, ball]));
  for (const ball of incoming) {
    if (Number.isInteger(ball.seq)) bySequence.set(ball.seq, { ...bySequence.get(ball.seq), ...ball });
  }
  return [...bySequence.values()].sort((left, right) => left.seq - right.seq).slice(-5000);
}

export function scoreBalls(balls, innings, cycle) {
  const current = balls.filter((ball) => (
    ball.innings === innings && (ball.cycle ?? 1) === (cycle ?? 1)
  ));
  const legalBalls = current.filter((ball) => ball.legal).length;
  const runs = current.reduce((total, ball) => total + (ball.runs ?? 0) + (ball.extraRuns ?? 0), 0);
  const wickets = current.filter((ball) => ball.wicket).length;
  return {
    innings,
    runs,
    wickets,
    legalBalls,
    overs: `${Math.floor(legalBalls / 6)}.${legalBalls % 6}`,
    runRate: legalBalls ? Number(((runs * 6) / legalBalls).toFixed(2)) : 0,
  };
}

export function useLiveMatch(matchId = 'demo') {
  const [match, setMatch] = useState(null);
  const [balls, setBalls] = useState([]);
  const [leaderboard, setLeaderboard] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [commentary, setCommentary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState('connecting');
  const [wakingUp, setWakingUp] = useState(false);
  const [retryKey, setRetryKey] = useState(0);
  const lastSequence = useRef(0);
  const matchRef = useRef(null);

  const scoreboard = useMemo(() => {
    if (!match) return null;
    return scoreBalls(balls, match.currentInnings ?? 1, match.cycle ?? 1);
  }, [balls, match]);

  useEffect(() => {
    const controller = new AbortController();
    let disposed = false;
    let socket;
    let reconnectTimer;
    let slowConnectionTimer;
    let matchRefreshPromise = null;
    let reconnectDelay = 700;
    let retryCount = 0;

    const armSlowConnectionHint = () => {
      window.clearTimeout(slowConnectionTimer);
      slowConnectionTimer = window.setTimeout(() => {
        if (!disposed) setWakingUp(true);
      }, 5000);
    };

    const addBalls = (incoming) => {
      if (!incoming.length) return;
      lastSequence.current = Math.max(lastSequence.current, ...incoming.map((ball) => ball.seq ?? 0));
      setBalls((previous) => mergeBySequence(previous, incoming));
    };

    const connect = () => {
      if (disposed) return;
      setConnection(retryCount ? 'reconnecting' : 'connecting');
      armSlowConnectionHint();
      socket = new WebSocket(getMatchSocketUrl(matchId, lastSequence.current));
      const activeSocket = socket;
      const connectTimeout = window.setTimeout(() => {
        if (activeSocket.readyState === WebSocket.CONNECTING) activeSocket.close();
      }, 12000);

      socket.addEventListener('open', () => {
        if (disposed) return;
        window.clearTimeout(connectTimeout);
        window.clearTimeout(slowConnectionTimer);
        setWakingUp(false);
        reconnectDelay = 700;
        retryCount = 0;
        setConnection('connected');
      });
      socket.addEventListener('message', (event) => {
        try {
          const message = JSON.parse(event.data);
          if (message.type === 'ball') {
            addBalls([message]);
            if (message.commentary) setCommentary({ seq: message.seq, text: message.commentary, source: message.commentarySource ?? 'gemini' });
            const currentMatch = matchRef.current;
            if (!matchRefreshPromise && currentMatch && (message.cycle > (currentMatch.cycle ?? 1) || message.innings > (currentMatch.currentInnings ?? 1))) {
              matchRefreshPromise = getMatches().then((matches) => {
                if (disposed) return;
                const updated = matches.find((item) => item.id === matchId);
                if (updated) {
                  matchRef.current = updated;
                  setMatch(updated);
                }
              }).catch(() => {}).finally(() => { matchRefreshPromise = null; });
            }
          }
          if (message.type === 'leaderboard' && message.matchId === matchId) {
            setLeaderboard(message.leaderboard ?? []);
          }
          if (message.type === 'chat' && message.matchId === matchId && message.message?.id) {
            setChatMessages((previous) => {
              const byId = new Map(previous.map((item) => [item.id, item]));
              byId.set(message.message.id, message.message);
              return [...byId.values()].slice(-50);
            });
          }
          if (message.type === 'commentary' && message.matchId === matchId) {
            setCommentary({ seq: message.seq, text: message.commentary, source: message.source ?? 'gemini' });
          }
          if (message.type === 'error') setError(message.error || 'Live feed encountered an error.');
        } catch {
          setError('Received an unreadable live update.');
        }
      });
      socket.addEventListener('error', () => {
        if (!disposed) setConnection('reconnecting');
      });
      socket.addEventListener('close', () => {
        window.clearTimeout(connectTimeout);
        if (disposed) return;
        setConnection('reconnecting');
        retryCount += 1;
        reconnectTimer = window.setTimeout(connect, reconnectDelay);
        reconnectDelay = Math.min(reconnectDelay * 1.7, 8000);
      });
    };

    async function load() {
      try {
        setLoading(true);
        setError('');
        setWakingUp(false);
        armSlowConnectionHint();
        await retryRequest(() => getHealth(controller.signal), { attempts: 3, signal: controller.signal });
        const matches = await retryRequest(() => getMatches(controller.signal), { attempts: 3, signal: controller.signal });
        if (disposed) return;
        const selectedMatch = matches.find((item) => item.id === matchId);
        if (!selectedMatch) {
          window.clearTimeout(slowConnectionTimer);
          setMatch(null);
          setLoading(false);
          setWakingUp(false);
          return;
        }
        matchRef.current = selectedMatch;
        setMatch(selectedMatch);
        const history = await retryRequest(() => getBalls(matchId, 0, controller.signal), { attempts: 3, signal: controller.signal });
        if (disposed) return;
        addBalls(history);
        const lastCommentary = [...history].reverse().find((ball) => ball.commentary);
        if (lastCommentary) setCommentary({ seq: lastCommentary.seq, text: lastCommentary.commentary, source: lastCommentary.commentarySource ?? 'gemini' });
        const leaders = await getLeaderboard(matchId, controller.signal).catch(() => []);
        if (disposed) return;
        setLeaderboard(leaders);
        setLoading(false);
        connect();
      } catch (requestError) {
        if (disposed || requestError.name === 'CanceledError' || requestError.name === 'AbortError') return;
        window.clearTimeout(slowConnectionTimer);
        setError(requestError.response?.data?.error || 'The live match server did not respond yet. Render’s free service may still be waking up; try again in a moment.');
        setLoading(false);
        setConnection('offline');
        setWakingUp(false);
      }
    }

    void load();
    return () => {
      disposed = true;
      controller.abort();
      window.clearTimeout(reconnectTimer);
      window.clearTimeout(slowConnectionTimer);
      socket?.close();
    };
  }, [matchId, retryKey]);

  const currentBalls = useMemo(() => {
    if (!match) return [];
    return balls.filter((ball) => (
      ball.innings === (match.currentInnings ?? 1) && (ball.cycle ?? 1) === (match.cycle ?? 1)
    ));
  }, [balls, match]);

  return {
    match,
    balls: currentBalls,
    leaderboard,
    chatMessages,
    commentary,
    scoreboard,
    loading,
    error,
    connection,
    wakingUp,
    retry: () => setRetryKey((value) => value + 1),
  };
}
