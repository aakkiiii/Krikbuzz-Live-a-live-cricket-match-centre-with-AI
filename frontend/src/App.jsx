import { useState } from 'react';
import { Activity, ArrowRight, CircleHelp, Flame, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react';
import AuthDialog from './components/AuthDialog.jsx';
import AskMatch from './components/AskMatch.jsx';
import BallFeed from './components/BallFeed.jsx';
import FanChat from './components/FanChat.jsx';
import Commentary from './components/Commentary.jsx';
import Leaderboard from './components/Leaderboard.jsx';
import PredictionCard from './components/PredictionCard.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { useLiveMatch } from './hooks/useLiveMatch.js';

function Header({ connection, user, onAccountClick }) {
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
        <button className={`avatar-button ${user ? 'avatar-button--signed-in' : ''}`} onClick={onAccountClick} type="button" aria-label={user ? `Sign out ${user.name}` : 'Sign in'} title={user ? `Signed in as ${user.name} · click to sign out` : 'Sign in'}><span>{user?.name?.slice(0, 1)?.toUpperCase() ?? 'F'}</span></button>
      </div>
    </header>
  );
}

function LoadingState({ wakingUp }) {
  return (
    <main className="page-shell" aria-label="Loading live match">
      <div className="loading-connect-note" role="status" aria-live="polite">
        <Activity size={16} className={wakingUp ? 'loading-connect-note__icon loading-connect-note__icon--active' : 'loading-connect-note__icon'} />
        <div>
          <strong>{wakingUp ? 'Waking up the live match server' : 'Connecting to the live match server'}</strong>
          <p>{wakingUp ? 'Render’s free server can take about 30–60 seconds to wake. We’re retrying automatically.' : 'Getting the latest score and ball-by-ball feed.'}</p>
        </div>
      </div>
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

function BroadcastHero({ match, scoreboard, connection, lastBall }) {
  const delivery = lastBall
    ? lastBall.wicket
      ? 'WICKET'
      : lastBall.extraType === 'wide'
        ? 'WIDE'
        : lastBall.extraType === 'no-ball'
          ? 'NO-BALL'
          : `${(lastBall.runs ?? 0) + (lastBall.extraRuns ?? 0)} RUN${(lastBall.runs ?? 0) + (lastBall.extraRuns ?? 0) === 1 ? '' : 'S'}`
    : 'FIRST BALL SOON';

  return (
    <section className="broadcast-hero" aria-label="Live cricket broadcast">
      <img
        className="broadcast-hero__photo"
        src="/images/night-cricket-stadium.jpg"
        alt="A packed cricket stadium under floodlights at night"
        fetchPriority="high"
      />
      <div className="broadcast-hero__shade" aria-hidden="true" />
      <div className="broadcast-hero__light-sweep" aria-hidden="true" />
      <span className="broadcast-hero__orbit" aria-hidden="true" />

      <div className="broadcast-hero__content">
        <div className="broadcast-hero__copy">
          <span className="eyebrow broadcast-hero__kicker"><span className="live-beacon" /> NIGHT MATCH · LIVE COVERAGE</span>
          <h1>Every ball.<br /><em>Under the lights.</em></h1>
          <p>Feel the crowd rise. Catch every moment as it happens.</p>
          <div className="broadcast-hero__location"><span /> {match.title}</div>
        </div>

        <aside className="broadcast-hud" aria-label="Live match snapshot">
          <div className="broadcast-hud__top">
            <span><i /> {connection === 'connected' ? 'ON AIR' : connection === 'connecting' ? 'CONNECTING' : connection === 'offline' ? 'OFFLINE' : 'RECONNECTING'}</span>
            <small>KRK / LIVE</small>
          </div>
          <div className="broadcast-hud__teams"><strong>{match.homeTeam}</strong><span>VS</span><strong>{match.awayTeam}</strong></div>
          <div className="broadcast-hud__score">
            <strong>{scoreboard.runs}<span>/</span>{scoreboard.wickets}</strong>
            <span>{scoreboard.overs} overs</span>
          </div>
          <div className="broadcast-hud__bottom">
            <span className="broadcast-hud__delivery"><i aria-hidden="true" /> {delivery}</span>
            <span>RR {scoreboard.runRate.toFixed(2)}</span>
          </div>
        </aside>
      </div>

      <a
        className="broadcast-hero__credit"
        href="https://unsplash.com/photos/a-cricket-stadium-is-filled-with-spectators-at-night-uplPFLDsn84"
        target="_blank"
        rel="noreferrer"
      >Photo: Zoshua Colah / Unsplash</a>
    </section>
  );
}

function LiveMatch() {
  const { match, balls, leaderboard, chatMessages, commentary, scoreboard, loading, error, connection, wakingUp, retry } = useLiveMatch('demo');
  const { session, signOut } = useAuth();
  const [authOpen, setAuthOpen] = useState(false);
  const handleAccountClick = () => session ? signOut() : setAuthOpen(true);

  if (loading) return <><Header connection="connecting" user={session?.user} onAccountClick={handleAccountClick} /><LoadingState wakingUp={wakingUp} /></>;
  if (error && !match) return <><Header connection="offline" user={session?.user} onAccountClick={handleAccountClick} /><ErrorState message={error} retry={retry} /></>;
  if (!match || !scoreboard) return <><Header connection={connection} user={session?.user} onAccountClick={handleAccountClick} /><EmptyState /></>;

  const lastBall = balls.at(-1);
  const targetOver = lastBall ? lastBall.over + 1 : 0;
  return (
    <>
      <Header connection={connection} user={session?.user} onAccountClick={handleAccountClick} />
      {wakingUp && connection !== 'connected' && <div className="waking-notice" role="status" aria-live="polite"><Activity size={14} /><span>Waking the live server and reconnecting. This can take about 30–60 seconds on Render’s free tier.</span></div>}
      <main className="page-shell" id="match">
        <BroadcastHero match={match} scoreboard={scoreboard} connection={connection} lastBall={lastBall} />

        {error && <div className="inline-alert" role="status"><WifiOff size={15} /> {error} <button type="button" onClick={retry}>Retry sync <ArrowRight size={13} /></button></div>}

        <Scoreboard match={match} scoreboard={scoreboard} connection={connection} />

        <div className="content-grid">
          <BallFeed balls={balls} />
          <aside className="right-rail">
            <Commentary balls={balls} commentary={commentary} />
            <AskMatch />
            <PredictionCard innings={match.currentInnings ?? 1} over={targetOver} session={session} onSignIn={() => setAuthOpen(true)} />
            <Leaderboard entries={leaderboard} />
            <FanChat session={session} incoming={chatMessages} onSignIn={() => setAuthOpen(true)} />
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
      {authOpen && <AuthDialog onClose={() => setAuthOpen(false)} />}
    </>
  );
}

export default function App() {
  return <AuthProvider><div className="app-background" id="top"><LiveMatch /></div></AuthProvider>;
}
