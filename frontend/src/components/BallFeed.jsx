import { CircleDot, Radio } from 'lucide-react';

function describe(ball) {
  if (ball.wicket) return { label: 'WICKET', className: 'delivery-chip--wicket', detail: 'Wicket' };
  if (ball.extraType === 'wide') return { label: 'WD', className: 'delivery-chip--extra', detail: `${ball.extraRuns} wide` };
  if (ball.extraType === 'no-ball') return { label: 'NB', className: 'delivery-chip--extra', detail: `${ball.extraRuns} no-ball` };
  if (ball.runs === 4) return { label: '4', className: 'delivery-chip--boundary', detail: 'FOUR' };
  if (ball.runs === 6) return { label: '6', className: 'delivery-chip--six', detail: 'SIX' };
  return { label: String((ball.runs ?? 0) + (ball.extraRuns ?? 0)), className: '', detail: ball.runs ? `${ball.runs} run${ball.runs === 1 ? '' : 's'}` : 'No run' };
}

function overLabel(ball) {
  return `${(ball.over ?? 0) + 1}.${ball.delivery ?? 1}`;
}

export default function BallFeed({ balls }) {
  const latest = [...balls].reverse().slice(0, 12);

  return (
    <section className="panel feed-panel panel-enter" aria-labelledby="feed-heading">
      <div className="section-heading">
        <div>
          <span className="eyebrow">THE ACTION</span>
          <h2 id="feed-heading">Ball by ball</h2>
        </div>
        <span className="feed-count"><Radio size={14} /> {balls.length} BALLS</span>
      </div>
      {latest.length === 0 ? (
        <div className="empty-feed">
          <span className="empty-feed__icon"><CircleDot size={19} /></span>
          <strong>Waiting for the first delivery</strong>
          <span>The live feed will appear here as soon as play begins.</span>
        </div>
      ) : (
        <ol className="ball-list" aria-live="polite" aria-relevant="additions">
          {latest.map((ball) => {
            const delivery = describe(ball);
            return (
              <li className="ball-row" key={ball.seq}>
                <span className="ball-row__over">{overLabel(ball)}</span>
                <span className={`delivery-chip ${delivery.className}`}>{delivery.label}</span>
                <div className="ball-row__copy">
                  <strong>{delivery.detail}</strong>
                  <span>{ball.bowler || 'Demo bowler'} to {ball.batter || 'Demo batter'}</span>
                </div>
                <span className="ball-row__seq">#{ball.seq}</span>
              </li>
            );
          })}
        </ol>
      )}
      <div className="feed-footer"><span /> Newest delivery at the top</div>
    </section>
  );
}
