import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { api, apiErrorMessage, tokenStore } from '../lib/api';
import './Login.css';

export default function PasswordRecovery({ reset = false }: { reset?: boolean }) {
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('token'));
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const invalidLink = reset && !/^[A-Za-z0-9_-]{64}$/.test(token ?? '');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    if (reset && password !== confirmation) {
      setError('Passwords do not match.');
      return;
    }
    setPending(true);
    try {
      if (reset) {
        await api.post('/auth/reset-password', { token, password });
        tokenStore.clear();
        window.history.replaceState(null, '', window.location.pathname);
      } else {
        await api.post('/auth/forgot-password', { email });
      }
      setDone(true);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f3f1e9] px-4">
      <section className="login-card" aria-labelledby="recovery-heading">
        <div className="login-card-heading">
          <Link className="login-card-wordmark" to="/welcome">Roomora</Link>
          <h2 id="recovery-heading">{reset ? 'Reset your password' : 'Forgot your password?'}</h2>
          {!done && !invalidLink && <p className="login-subtitle">{reset ? 'Choose a new password for your account.' : 'Enter your account email to request a reset link.'}</p>}
        </div>

        {done ? (
          <p className="mt-5 text-sm text-ink-700" role="status">
            {reset ? 'Your password has been updated.' : 'If an eligible account matches that email, you’ll receive a reset link. Check your inbox and spam folder.'}
          </p>
        ) : invalidLink ? (
          <p className="mt-5 text-sm text-ink-700">This reset link is invalid. Request a new link below.</p>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={submit}>
            {reset ? (
              <>
                <div>
                  <label className="login-label" htmlFor="new-password">New password</label>
                  <input className="login-input" id="new-password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}" aria-describedby="password-rules" value={password} onChange={(event) => setPassword(event.target.value)} />
                  <p id="password-rules" className="mt-2 text-xs text-ink-600">Use at least 8 characters with uppercase, lowercase and a number.</p>
                </div>
                <div>
                  <label className="login-label" htmlFor="confirm-password">Confirm new password</label>
                  <input className="login-input" id="confirm-password" type="password" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
                </div>
              </>
            ) : (
              <div>
                <label className="login-label" htmlFor="recovery-email">Account email</label>
                <input className="login-input" id="recovery-email" type="email" autoComplete="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
            )}
            {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
            <button className="login-submit" disabled={pending}>
              {pending ? (reset ? 'Saving…' : 'Requesting…') : (reset ? 'Set new password' : 'Send reset link')}
            </button>
          </form>
        )}
        <div className="login-card-footer">
          {reset && !done && <Link to="/forgot-password">Request a new link</Link>}
          {reset && done ? <a href="/login">Sign in</a> : <Link to="/login">Back to sign in</Link>}
        </div>
      </section>
    </main>
  );
}
