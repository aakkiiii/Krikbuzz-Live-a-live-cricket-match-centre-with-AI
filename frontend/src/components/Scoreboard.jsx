import { Activity, ArrowUpRight, CircleDot } from 'lucide-react';

function initials(team = '') {
  return team.split(/\s+/).map((part) => part[0]).join('').slice(0, 3).toUpperCase() || '—';
}

export default function Scoreboard({ match, scoreboard, connection }) {
  const batting = match.battingTeam;
  const battingInitials = initials(batting);

  return (
    <section className="score-hero panel-enter" aria-label="Live scoreboard">
      <div className="score-hero__mesh" aria-hidden="true" />
      <div className="score-hero__topline">
        <div className="match-meta">
          <span className="eyebrow"><span className="eyebrow-dot" /> T20 · MATCH CENTRE</span>
          <span className="match-title">{match.title}</span>
        </div>
        <span className={`connection-pill connection-pill--${connection}`}>
          <span className="connection-pill__dot" />
          {connection === 'connected' ? 'LIVE' : connection === 'connecting' ? 'CONNECTING' : connection === 'offline' ? 'OFFLINE' : 'RECONNECTING'}
        </span>
      </div>

      <div className="score-hero__teams">
        <div className={`team-mark ${batting === match.homeTeam ? 'team-mark--batting' : ''}`}>
          <span className="team-mark__crest">{initials(match.homeTeam)}</span>
          <span className="team-mark__name">{match.homeTeam}</span>
          {batting === match.homeTeam && <span className="team-mark__batting"><CircleDot size={11} /> Batting</span>}
        </div>
        <span className="versus">VS</span>
        <div className={`team-mark team-mark--away ${batting === match.awayTeam ? 'team-mark--batting' : ''}`}>
          <span className="team-mark__crest">{initials(match.awayTeam)}</span>
          <span className="team-mark__name">{match.awayTeam}</span>
          {batting === match.awayTeam && <span className="team-mark__batting"><CircleDot size={11} /> Batting</span>}
        </div>
      </div>

      <div className="score-hero__main">
        <div className="score-number" aria-live="polite">
          <span className="score-number__teams">{battingInitials}</span>
          <span className="score-number__value">{scoreboard.runs}<span className="score-number__divider">/</span>{scoreboard.wickets}</span>
          <span className="score-number__overs">{scoreboard.overs} <span>OVERS</span></span>
        </div>
        <div className="score-hero__stats">
          <div className="stat-tile">
            <span className="stat-tile__label"><Activity size={13} /> RUN RATE</span>
            <strong>{scoreboard.runRate.toFixed(2)}</strong>
            <span className="stat-tile__sub">runs per over</span>
          </div>
          <div className="stat-tile stat-tile--muted">
            <span className="stat-tile__label">INNINGS</span>
            <strong>{String(match.currentInnings ?? 1).padStart(2, '0')}</strong>
            <span className="stat-tile__sub">of 2</span>
          </div>
        </div>
      </div>

      <div className="score-hero__footer">
        <span><span className="footer-live-dot" /> MATCH IN PROGRESS</span>
        <span className="score-hero__hint">Ball {scoreboard.legalBalls} <ArrowUpRight size={14} /></span>
      </div>
    </section>
  );
}
