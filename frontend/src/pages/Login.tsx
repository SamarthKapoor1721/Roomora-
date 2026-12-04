import StarBorder from '../components/StarBorder';
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { apiErrorMessage, warmApi } from '../lib/api';
import { useAuth } from '../lib/auth';
import { ErrorBanner } from '../components/ui';
import GoogleSignIn from '../components/GoogleSignIn';
import { Icon } from '../components/Icon';
import './Login.css';

export default function Login() {
  const { user, login, googleLogin } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const selectedRole = searchParams.get('role') === 'OWNER' ? 'OWNER' : 'TENANT';
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [slowConnection, setSlowConnection] = useState(false);

  useEffect(() => { warmApi(); }, []);
  useEffect(() => {
    if (!busy) {
      setSlowConnection(false);
      return;
    }
    const timer = window.setTimeout(() => setSlowConnection(true), 8_000);
    return () => window.clearTimeout(timer);
  }, [busy]);

  if (user) return <Navigate to={`/${user.role.toLowerCase()}`} replace />;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const signedIn = await login(identifier, password);
      navigate(`/${signedIn.role.toLowerCase()}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const signInWithGoogle = async (credential: string) => {
    setBusy(true);
    setError('');
    try {
      const signedIn = await googleLogin(credential);
      navigate(`/${signedIn.role.toLowerCase()}`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-shell">
      <section className="login-story" aria-label="About Roomora">
        <img className="login-story-image" src="/images/login-rental-home.jpg" alt="A bright rental home with two people reviewing documents at a table" />
        <div className="login-story-shade" />
        <div className="login-story-top">
          <Link to="/welcome" className="login-wordmark">Roomora</Link>
          <span className="login-story-edition">The rental workspace</span>
        </div>
        <div className="login-story-copy">
          <span className="login-story-rule" />
          <p className="login-story-kicker">A more thoughtful way to rent</p>
          <h1>Home is in<br /><em>the details.</em></h1>
          <p className="login-story-description">Everything from the first viewing to the everyday details, beautifully in hand.</p>
        </div>
        <div className="login-story-bottom"><span>ROOMORA / 01</span><span>Made for the places we live.</span></div>
      </section>

      <section className="login-access" aria-label="Sign in">
        <div className="login-access-top"><span>ROOMORA&nbsp; / &nbsp;ACCOUNT ACCESS</span></div>
        <div className="login-card login-signin-card">
          <div className="login-card-heading">
            <Link to="/welcome" className="login-card-wordmark">Roomora</Link>
            <h2>Welcome back<span className="login-heading-dot">.</span></h2>
            <p className="login-subtitle">Sign in to your Roomora account.</p>
          </div>

          {error && <div className="login-error"><ErrorBanner message={error} /></div>}
          {slowConnection && <p className="login-connection-note" role="status">Still connecting to the server. Your sign-in is in progress.</p>}
          <div className="login-google"><GoogleSignIn onCredential={signInWithGoogle} disabled={busy} /></div>
          <div className="login-divider"><span />or sign in with a password<span /></div>

          <form onSubmit={submit} className="login-form">
            <label className="login-label" htmlFor="login-email">Gmail or staff credentials</label>
            <input id="login-email" className="login-input" type="text" autoComplete="username" placeholder="Gmail, staff email, phone or worker ID" value={identifier} onChange={(event) => setIdentifier(event.target.value)} required />
            <div className="login-password-label flex items-center justify-between gap-3">
              <label className="login-label" htmlFor="login-password">Password</label>
              <Link className="login-forgot-link" to="/forgot-password">Forgot password?</Link>
            </div>
            <div className="login-password-wrap">
              <input id="login-password" className="login-input" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={(event) => setPassword(event.target.value)} required />
              <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
            </div>
            <StarBorder type="submit" className="login-submit" disabled={busy} color="#d7edc4" trailColor="#83ab78" radius={9} thickness={1.5} glow={0.45}><span>{busy ? 'Signing in…' : 'Sign in to your workspace'}</span><Icon name="arrowRight" size={19} className="login-submit-arrow" /></StarBorder>
          </form>
          <div className="login-card-footer"><span>New to Roomora?</span><Link to={`/register?role=${selectedRole}`}>Create an account <Icon name="arrowRight" size={14} /></Link></div>
        </div>
        <div className="login-access-bottom"><span>One place for every part of home.</span><span>© Roomora</span></div>
      </section>
    </main>
  );
}
