import { Crown, Medal, Trophy } from 'lucide-react';

const icons = [Crown, Medal, Trophy];

export default function Leaderboard({ entries }) {
  const top = entries.slice(0, 5);
  return (
    <section className="panel leaderboard-panel panel-enter">
      <div className="section-heading section-heading--compact">
        <div><span className="eyebrow">FAN STANDINGS</span><h2>Leaderboard</h2></div>
        <span className="leaderboard-icon"><Trophy size={15} /></span>
      </div>
      {top.length ? (
        <ol className="leader-list">
          {top.map((entry, index) => {
            const RankIcon = icons[index] ?? null;
            return (
              <li className={`leader-row ${index === 0 ? 'leader-row--top' : ''}`} key={entry.userId}>
                <span className="leader-rank">{RankIcon ? <RankIcon size={13} /> : String(entry.rank).padStart(2, '0')}</span>
                <span className="leader-avatar">{entry.name?.slice(0, 1)?.toUpperCase() ?? '?'}</span>
                <span className="leader-name">{entry.name}</span>
                <span className="leader-points">{entry.points}<small>PTS</small></span>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="leader-empty"><span><Trophy size={16} /></span><strong>First place is wide open.</strong><small>Make a prediction to join the board.</small></div>
      )}
      <div className="leader-footer">Correct calls score 10 · adjacent calls score 3</div>
    </section>
  );
}
