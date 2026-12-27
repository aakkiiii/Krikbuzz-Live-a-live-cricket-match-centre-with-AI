import { useState } from 'react';
import { ArrowRight, Bot, LoaderCircle, Sparkles } from 'lucide-react';
import { askMatch } from '../services/matchApi.js';

const examples = ['Top scorer?', 'Wickets fallen?', 'Current run rate?'];

export default function AskMatch() {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const clean = question.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError('');
    setAnswer('');
    try {
      setAnswer(await askMatch('demo', clean));
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Match answers are unavailable right now. Try again shortly.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="panel ask-panel panel-enter">
      <div className="section-heading section-heading--compact">
        <div><span className="eyebrow">GROUNDED IN THE GAME</span><h2>Ask the match</h2></div>
        <span className="ask-icon"><Bot size={16} /></span>
      </div>
      <p className="ask-intro">Quick answers from the scorebook. No guesswork.</p>
      <div className="ask-examples" aria-label="Example questions">
        {examples.map((example) => <button key={example} onClick={() => setQuestion(example)} type="button">{example}</button>)}
      </div>
      <form className="ask-composer" onSubmit={submit}>
        <label className="sr-only" htmlFor="ask-match-question">Ask a question about the match</label>
        <input id="ask-match-question" maxLength={500} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask about this match…" value={question} />
        <button disabled={!question.trim() || loading} type="submit" aria-label="Ask the match">{loading ? <LoaderCircle className="ask-spinner" size={14} /> : <ArrowRight size={14} />}</button>
      </form>
      {answer && <div className="ask-answer"><span><Sparkles size={12} /></span><p>{answer}</p></div>}
      {error && <p className="ask-error" role="alert">{error}</p>}
      <div className="ask-footnote">Answers use stored balls and backend-calculated stats.</div>
    </section>
  );
}
