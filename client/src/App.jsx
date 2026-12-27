import { Activity, ArrowRight, CircleHelp, Flame, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import BallFeed from './components/BallFeed.jsx';
import Commentary from './components/Commentary.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import { useLiveMatch } from './hooks/useLiveMatch.js';

function Header({ connection }) {
  return (
    <header className="site-header">
      <a className="brand-lockup" href="#top" aria-label="Krikbuzz Live home">
        <span className="brand-mark"><span /></span>
        <span className="brand-word">krik<span>buzz</span><small>LIVE</small></span>
      </a>
      <nav className="main-nav" aria-label="Main navigation">
        <a className="main-nav__active" href="#match">MATCH CENTRE</a>
        <span className="main-nav__soon">FAN ZONE <small>SOON</small></span>
      </nav>
      <div className="header-tools">
        <span className={`header-connection header-connection--${connection}`}>
          <span /> {connection === 'connected' ? 'STREAMING LIVE' : connection === 'offline' ? 'OFFLINE' : 'SYNCING'}
        </span>
        <button className="avatar-button" type="button" aria-label="Fan account"><span>F</span></button>
      </div>
    </header>
  );
}

function LoadingState() {
  return (
    <main className="page-shell" aria-label="Loading live match">
      <div className="loading-banner"><span className="skeleton skeleton--short" /><span className="skeleton skeleton--long" /></div>
      <div className="score-skeleton panel"><span className="skeleton skeleton--medium" /><span className="skeleton skeleton--score" /><span className="skeleton skeleton--medium" /></div>
      <div className="content-grid"><div className="panel feed-skeleton"><span className="skeleton skeleton--medium" /><span className="skeleton" /><span className="skeleton" /><span className="skeleton" /></div><div className="panel side-skeleton"><span className="skeleton skeleton--medium" /><span className="skeleton" /></div></div>
    </main>
  );
}

function ErrorState({ message, retry }) {
  return (
    <main className="state-wrap">
      <section className="state-card">
        <span className="state-icon state-icon--error"><WifiOff size={21} /></span>
        <span className="eyebrow">CONNECTION INTERRUPTED</span>
        <h1>We lost the signal.</h1>
        <p>{message}</p>
        <button className="primary-button" onClick={retry} type="button"><RefreshCw size={15} /> Try again</button>
      </section>
    </main>
  );
}

function EmptyState() {
  return (
    <main className="state-wrap">
      <section className="state-card">
        <span className="state-icon"><CircleHelp size={22} /></span>
        <span className="eyebrow">NO MATCH FOUND</span>
        <h1>The pitch is quiet.</h1>
        <p>The demo match isn’t available yet. Check back when the match centre is live.</p>
      </section>
    </main>
  );
}

function LiveMatch() {
  const { match, balls, scoreboard, loading, error, connection, retry } = useLiveMatch('demo');

  if (loading) return <><Header connection="connecting" /><LoadingState /></>;
  if (error && !match) return <><Header connection="offline" /><ErrorState message={error} retry={retry} /></>;
  if (!match || !scoreboard) return <><Header connection={connection} /><EmptyState /></>;

  const lastBall = balls.at(-1);
  return (
    <>
      <Header connection={connection} />
      <main className="page-shell" id="match">
        <section className="intro-row">
          <div>
            <span className="eyebrow intro-kicker"><span className="live-beacon" /> CRICKET, WITHOUT THE WAIT</span>
            <h1>The game moves.<br /><em>We keep you close.</em></h1>
            <p>Every delivery, every turning point — right here, right now.</p>
          </div>
          <div className="broadcast-stamp"><span className="broadcast-stamp__ring"><Activity size={18} /></span><span>REAL-TIME<br /><b>MATCH DATA</b></span></div>
        </section>

        {error && <div className="inline-alert" role="status"><WifiOff size={15} /> {error} <button type="button" onClick={retry}>Retry sync <ArrowRight size={13} /></button></div>}

        <Scoreboard match={match} scoreboard={scoreboard} connection={connection} />

        <div className="content-grid">
          <BallFeed balls={balls} />
          <aside className="right-rail">
            <Commentary balls={balls} />
            <section className="panel crease-panel panel-enter">
              <div className="section-heading section-heading--compact">
                <div><span className="eyebrow">IN THE MIDDLE</span><h2>At the crease</h2></div>
                <span className="crease-flame"><Flame size={16} /></span>
              </div>
              {lastBall ? (
                <div className="crease-player"><span className="player-avatar">{(lastBall.batter || 'A').slice(0, 1)}</span><div><strong>{lastBall.batter || 'A. Opener'}</strong><span>On strike · {match.battingTeam}</span></div><span className="crease-status"><span /> LIVE</span></div>
              ) : <p className="pulse-copy">Players will appear here after the first ball.</p>}
              <div className="crease-note"><ShieldCheck size={14} /> Score updates are saved as they happen</div>
            </section>
          </aside>
        </div>

        <footer className="page-footer"><span>KRK / LIVE</span><span>MADE FOR THE MOMENT <b>·</b> BALL BY BALL</span><span>DEMO MATCH <span className="footer-live-dot" /></span></footer>
      </main>
    </>
  );
}

export default function App() {
  return <div className="app-background" id="top"><LiveMatch /></div>;
}
