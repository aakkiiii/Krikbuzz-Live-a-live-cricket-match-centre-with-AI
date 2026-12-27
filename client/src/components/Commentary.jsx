import { Sparkles, TrendingUp } from 'lucide-react';

export default function Commentary({ balls, commentary }) {
  const legal = balls.filter((ball) => ball.legal).slice(-6);
  const recentRuns = legal.reduce((sum, ball) => sum + (ball.runs ?? 0) + (ball.extraRuns ?? 0), 0);
  const recentWickets = legal.filter((ball) => ball.wicket).length;
  const boundaryCount = legal.filter((ball) => ball.runs === 4 || ball.runs === 6).length;

  return (
    <section className="panel pulse-panel panel-enter">
      <div className="section-heading section-heading--compact">
        <div>
          <span className="eyebrow">FORM, RIGHT NOW</span>
          <h2>Match pulse</h2>
        </div>
        <span className="spark-icon"><Sparkles size={16} /></span>
      </div>
      {legal.length === 0 ? (
        <p className="pulse-copy">The match story starts with the first legal ball. We’re ready when play begins.</p>
      ) : (
        <>
          <p className="pulse-copy">Across the last <b>{legal.length}</b> legal deliveries, the batting side has added <b>{recentRuns}</b> runs{recentWickets ? ` and lost ${recentWickets} wicket${recentWickets === 1 ? '' : 's'}` : ''}.</p>
          <div className="pulse-stat-row">
            <span><TrendingUp size={15} /> {recentRuns} <small>RUNS</small></span>
            <span><span className="pulse-boundary-dot" /> {boundaryCount} <small>BOUNDARIES</small></span>
          </div>
        </>
      )}
      <div className="ai-commentary" aria-live="polite">
        <span className="ai-commentary__label"><Sparkles size={11} /> AI COMMENTARY</span>
        <p>{commentary?.text ?? 'A fresh call will land after the next delivery.'}</p>
      </div>
      <div className="pulse-note"><span /> Calculated from live ball data</div>
    </section>
  );
}
