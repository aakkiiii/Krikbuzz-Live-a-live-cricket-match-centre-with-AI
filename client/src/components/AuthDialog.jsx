import { useState } from 'react';
import { ArrowRight, LockKeyhole, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function AuthDialog({ onClose }) {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'signup') await signUp(email, password, name);
      else await signIn(email, password);
      onClose();
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Could not sign you in. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="auth-dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="dialog-close" type="button" onClick={onClose} aria-label="Close sign in"><X size={17} /></button>
        <span className="auth-dialog__icon"><LockKeyhole size={18} /></span>
        <span className="eyebrow">FAN ACCOUNT</span>
        <h2 id="auth-title">{mode === 'login' ? 'Back in the game.' : 'Join the stands.'}</h2>
        <p>{mode === 'login' ? 'Sign in to make your match calls.' : 'Create an account to predict every over.'}</p>
        <form className="auth-form" onSubmit={submit}>
          {mode === 'signup' && <label>Name<input autoComplete="name" maxLength="80" onChange={(event) => setName(event.target.value)} required value={name} /></label>}
          <label>Email<input autoComplete="email" onChange={(event) => setEmail(event.target.value)} required type="email" value={email} /></label>
          <label>Password<input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength="8" onChange={(event) => setPassword(event.target.value)} required type="password" value={password} /></label>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <button className="prediction-submit auth-submit" disabled={busy} type="submit">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create fan account'} <ArrowRight size={14} /></button>
        </form>
        <button className="auth-switch" onClick={() => { setError(''); setMode(mode === 'login' ? 'signup' : 'login'); }} type="button">
          {mode === 'login' ? 'New around here? Create a fan account' : 'Already a fan? Sign in'}
        </button>
      </section>
    </div>
  );
}
