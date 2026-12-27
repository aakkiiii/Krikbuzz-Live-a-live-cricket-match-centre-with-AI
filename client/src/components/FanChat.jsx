import { useEffect, useRef, useState } from 'react';
import { MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { postChat } from '../services/matchApi.js';

function mergeMessages(previous, incoming) {
  const byId = new Map(previous.map((message) => [message.id, message]));
  for (const message of incoming) byId.set(message.id, message);
  return [...byId.values()].sort((left, right) => new Date(left.createdAt) - new Date(right.createdAt)).slice(-50);
}

export default function FanChat({ session, incoming = [], onSignIn }) {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const scrollRef = useRef(null);

  useEffect(() => setMessages((previous) => mergeMessages(previous, incoming)), [incoming]);
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages]);

  async function submit(event) {
    event.preventDefault();
    const clean = text.trim();
    if (!clean || !session?.token || sending) return;
    setSending(true);
    setError('');
    try {
      const message = await postChat('demo', clean, session.token);
      setMessages((previous) => mergeMessages(previous, [message]));
      setText('');
    } catch (requestError) {
      if (requestError.response?.status === 422) setError('That message was blocked by chat moderation.');
      else if (requestError.response?.status === 429) setError('Chat is moving fast. Try again in a few seconds.');
      else setError(requestError.response?.data?.error || 'Could not send your message. Try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="panel chat-panel panel-enter">
      <div className="section-heading section-heading--compact">
        <div><span className="eyebrow">FROM THE STANDS</span><h2>Fan chat</h2></div>
        <span className="chat-icon"><MessageCircle size={15} /></span>
      </div>
      <div className="chat-stream" ref={scrollRef} aria-live="polite" aria-relevant="additions">
        {messages.length ? messages.map((message) => (
          <article className={`chat-message ${message.userId === session?.user?.id ? 'chat-message--mine' : ''}`} key={message.id}>
            <span className="chat-avatar">{message.userName?.slice(0, 1)?.toUpperCase() ?? '?'}</span>
            <div className="chat-message__body"><strong>{message.userName}</strong><p>{message.text}</p></div>
          </article>
        )) : (
          <div className="chat-empty"><span><MessageCircle size={15} /></span><strong>Say the first thing.</strong><small>Cheer, react, and enjoy the match together.</small></div>
        )}
      </div>
      {error && <p className="chat-error" role="alert">{error}</p>}
      {session ? (
        <form className="chat-composer" onSubmit={submit}>
          <label className="sr-only" htmlFor="fan-chat-message">Write a fan chat message</label>
          <input id="fan-chat-message" maxLength={500} onChange={(event) => setText(event.target.value)} placeholder="Send a message…" value={text} />
          <button disabled={!text.trim() || sending} type="submit" aria-label="Send message"><Send size={14} /></button>
        </form>
      ) : (
        <button className="chat-sign-in" onClick={onSignIn} type="button">Sign in to join the chat <Send size={12} /></button>
      )}
      <div className="chat-trust"><ShieldCheck size={13} /> Be kind. Messages are moderated before they appear.</div>
    </section>
  );
}
