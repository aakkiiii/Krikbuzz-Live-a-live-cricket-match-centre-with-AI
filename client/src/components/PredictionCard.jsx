import { useEffect, useState } from 'react';
import { ArrowUpRight, LockKeyhole, Sparkles } from 'lucide-react';
import { postPrediction } from '../services/matchApi.js';

const buckets = [
  { value: '0-5', title: '0 — 5', detail: 'Quiet over' },
  { value: '6-10', title: '6 — 10', detail: 'Steady runs' },
  { value: '11+', title: '11+', detail: 'Big over' },
];

export default function PredictionCard({ innings, over, session, onSignIn }) {
  const [selected, setSelected] = useState('');
  const [locked, setLocked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setSelected('');
    setLocked(false);
    setNotice('');
  }, [innings, over]);

  async function submit() {
    if (!session?.token || !selected) return;
    setSubmitting(true);
    setNotice('');
    try {
      await postPrediction('demo', { innings, over, bucket: selected }, session.token);
      setLocked(true);
      setNotice(`Your ${selected} call is in. Good luck.`);
    } catch (error) {
      const message = error.response?.data?.error || 'Could not save your prediction. Try again.';
      setNotice(message);
      if (error.response?.status === 409) setLocked(true);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <section className="panel prediction-panel panel-enter">
      <div className="section-heading section-heading--compact">
        <div><span className="eyebrow">YOUR CALL</span><h2>Predict the over</h2></div>
        <span className="prediction-icon"><Sparkles size={15} /></span>
      </div>
      <div className="prediction-target"><span>INNINGS {innings}</span><b>OVER {String(over + 1).padStart(2, '0')}</b></div>
      {locked ? (
        <div className="prediction-locked"><span><LockKeyhole size={15} /></span><strong>{notice || 'This over is locked.'}</strong><small>Predictions lock when the first ball is bowled.</small></div>
      ) : (
        <>
          <p className="prediction-prompt">How many runs will they make?</p>
          <div className="bucket-options">
            {buckets.map((bucket) => (
              <button
                className={`bucket-option ${selected === bucket.value ? 'bucket-option--selected' : ''}`}
                disabled={!session}
                key={bucket.value}
                onClick={() => setSelected(bucket.value)}
                type="button"
                aria-pressed={selected === bucket.value}
              >
                <strong>{bucket.title}</strong><span>{bucket.detail}</span>
              </button>
            ))}
          </div>
          {session ? (
            <button className="prediction-submit" disabled={!selected || submitting} onClick={submit} type="button">
              {submitting ? 'Saving your call…' : 'Lock in prediction'} <ArrowUpRight size={14} />
            </button>
          ) : (
            <button className="prediction-submit" onClick={onSignIn} type="button">Sign in to predict <ArrowUpRight size={14} /></button>
          )}
          {notice && <p className="prediction-notice" role="status">{notice}</p>}
        </>
      )}
      <div className="prediction-points"><span>SCORING</span><b>EXACT +10</b><b>NEAR +3</b></div>
    </section>
  );
}
