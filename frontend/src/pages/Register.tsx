import StarBorder from '../components/StarBorder';
import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiErrorMessage, warmApi } from '../lib/api';
import { accountRoleLabels, useAuth, type Role, type SignupChallenge } from '../lib/auth';
import { ErrorBanner, Spinner } from '../components/ui';
import GoogleSignIn from '../components/GoogleSignIn';
import { Icon } from '../components/Icon';
import './Login.css';
import './Register.css';

export default function Register() {
  const { user, loading, register, registerGoogle, resendSignup, confirmSignup } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: (searchParams.get('role') === 'OWNER' ? 'OWNER' : 'TENANT') as 'TENANT' | 'OWNER',
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [challenge, setChallenge] = useState<SignupChallenge | null>(null);
  const [code, setCode] = useState('');
  const [resendReady, setResendReady] = useState(false);
  const [existingRole, setExistingRole] = useState<Role | null>(null);
  const [notice, setNotice] = useState('');
  const accountRole = user?.role ?? existingRole;

  useEffect(() => { warmApi(); }, []);
  useEffect(() => {
    if (!challenge) return;
    setResendReady(false);
    const delay = Math.max(0, Math.min(60_000, Date.parse(challenge.resendAfter) - Date.now()));
    const timer = window.setTimeout(() => setResendReady(true), delay);
    return () => window.clearTimeout(timer);
  }, [challenge]);

  const chooseRole = (role: 'TENANT' | 'OWNER') => {
    setForm((current) => ({ ...current, role }));
    setSearchParams({ role }, { replace: true });
    setError('');
  };

  if (loading) return <Spinner label="Checking your account…" />;

  const request = async (work: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
    } catch (err) {
      const apiError = isAxiosError(err) ? err.response?.data?.error : undefined;
      const role = apiError?.details?.role;
      if (apiError?.code === 'ACCOUNT_EXISTS' && typeof role === 'string' && Object.hasOwn(accountRoleLabels, role)) {
        setExistingRole(role as Role);
        setChallenge(null);
        setForm((current) => ({ ...current, password: '' }));
      } else {
        setError(apiErrorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const startVerification = async (signup: Promise<SignupChallenge>) => {
    setChallenge(await signup);
    setForm((current) => ({ ...current, password: '' }));
    setCode('');
  };

  const startAgain = () => {
    setChallenge(null);
    setExistingRole(null);
    setCode('');
    setError('');
    setNotice('');
  };

  return (
    <main className="login-shell register-shell">
      <section className="login-story" aria-label="Welcome to Roomora">
        <img className="login-story-image" src="/images/login-rental-home.jpg" alt="A sunlit home with two people reviewing rental documents" />
        <div className="login-story-shade" />
        <div className="login-story-top">
          <Link to="/welcome" className="login-wordmark">Roomora</Link>
          <span className="login-story-edition">Make yourself at home</span>
        </div>
        <div className="login-story-copy">
          <span className="login-story-rule" />
          <p className="login-story-kicker">Your next chapter starts here</p>
          <h1>A fresh start.<br /><em>More room to grow.</em></h1>
          <p className="login-story-description">Find your place, manage your rentals, and keep the everyday details beautifully in hand.</p>
        </div>
        <div className="login-story-bottom"><span>THE RENTAL WORKSPACE</span><span>Made for the places we live.</span></div>
      </section>

      <section className="login-access" aria-label="Create an account">
        <div className="register-topbar"><Link to="/welcome"><span aria-hidden="true">←</span>Back to Roomora</Link><Link to="/login">Sign in <Icon name="arrowRight" size={14} /></Link></div>
        <div className="login-card register-card">
          <div className="login-card-heading">
            <Link to="/welcome" className="login-card-wordmark">Roomora</Link>
            <h2>{accountRole ? 'Account already exists' : challenge ? 'Verify your Gmail' : 'Create your account'}<span className="login-heading-dot">.</span></h2>
            <p className="login-subtitle">
              {accountRole ? <>Your Roomora role is <strong>{accountRoleLabels[accountRole]}</strong>.</> : challenge ? <>Enter the six-digit code sent to <strong className="break-all">{challenge.email}</strong>. It expires in 10 minutes.</> : 'Use a Gmail address to sign up for Roomora.'}
            </p>
          </div>

          {error && <div className="login-error" role="alert"><ErrorBanner message={error} /></div>}
          {accountRole ? (
            <div className="login-card-footer register-actions">
              <Link to={user ? `/${user.role.toLowerCase()}` : `/login?role=${accountRole}`}>
                {user ? 'Open your workspace' : 'Sign in to your account'} <Icon name="arrowRight" size={14} />
              </Link>
              {!user && <button type="button" className="login-forgot-link" onClick={startAgain}>Use another Gmail address</button>}
            </div>
          ) : challenge ? (
            <form className="login-form mt-6" onSubmit={(event) => {
              event.preventDefault();
              void request(async () => {
                const signedIn = await confirmSignup(challenge.challengeId, code);
                navigate(`/${signedIn.role.toLowerCase()}`, { replace: true });
              });
            }}>
              <label className="login-label" htmlFor="register-code">Verification code</label>
              <input id="register-code" className="login-input font-mono tracking-[0.3em]" type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="[0-9]{6}" placeholder="000000" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} disabled={busy} required autoFocus />
              {notice && <p className="login-connection-note" role="status">{notice}</p>}
              <StarBorder type="submit" className="login-submit" disabled={busy || code.length !== 6} color="#d7edc4" trailColor="#83ab78" radius={9} thickness={1.5} glow={0.45}><span>{busy ? 'Working…' : 'Verify and create account'}</span><Icon name="arrowRight" size={19} className="login-submit-arrow" /></StarBorder>
              <div className="login-card-footer register-actions">
                <button type="button" className="login-forgot-link disabled:opacity-50" disabled={busy || !resendReady} onClick={() => void request(async () => {
                  setChallenge(await resendSignup(challenge.challengeId));
                  setCode('');
                  setNotice('A new code was sent to your Gmail.');
                })}>Resend code</button>
                <button type="button" className="login-forgot-link" disabled={busy} onClick={startAgain}>Start over</button>
              </div>
            </form>
          ) : (
            <>
              <div className="login-role-section">
                <p className="login-role-label">Create an account as</p>
                <div className="login-role-options" role="group" aria-label="Choose account type">
                  <button type="button" className={`login-role-option ${form.role === 'TENANT' ? 'is-selected' : ''}`} aria-pressed={form.role === 'TENANT'} onClick={() => chooseRole('TENANT')} disabled={busy}><Icon name="home" size={18} /><span>Tenant</span></button>
                  <button type="button" className={`login-role-option ${form.role === 'OWNER' ? 'is-selected' : ''}`} aria-pressed={form.role === 'OWNER'} onClick={() => chooseRole('OWNER')} disabled={busy}><Icon name="building" size={18} /><span>Property owner</span></button>
                </div>
              </div>

              <div className="login-google"><GoogleSignIn onCredential={(credential) => void request(() => startVerification(registerGoogle(credential, form.role)))} disabled={busy} /></div>
              <div className="login-divider"><span />or sign up with Gmail<span /></div>

              <form onSubmit={(event) => { event.preventDefault(); void request(() => startVerification(register(form))); }} className="login-form">
                <label className="login-label" htmlFor="register-name">Full name</label>
                <input id="register-name" className="login-input" autoComplete="name" placeholder="Your full name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} disabled={busy} required />
                <label className="login-label register-next-label" htmlFor="register-email">Gmail address</label>
                <input id="register-email" className="login-input" type="email" autoComplete="email" placeholder="you@gmail.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={busy} required />
                <label className="login-label register-next-label" htmlFor="register-password">Password</label>
                <div className="login-password-wrap">
                  <input id="register-password" className="login-input" type={showPassword ? 'text' : 'password'} autoComplete="new-password" placeholder="Create a password" minLength={8} pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{8,}" title="Use at least 8 characters, with an uppercase letter, a lowercase letter and a number." aria-describedby="register-password-requirements" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} disabled={busy} required />
                  <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? 'Hide' : 'Show'}</button>
                </div>
                <div id="register-password-requirements" className="register-password-requirements">
                  {[
                    { label: '8+ characters', valid: form.password.length >= 8 },
                    { label: 'Upper & lowercase', valid: /[A-Z]/.test(form.password) && /[a-z]/.test(form.password) },
                    { label: 'A number', valid: /[0-9]/.test(form.password) },
                  ].map((rule) => <span key={rule.label} className={rule.valid ? 'is-met' : ''}><Icon name="check" size={12} /><span>{rule.label}<span className="sr-only">{rule.valid ? ': met' : ': required'}</span></span></span>)}
                </div>
                <StarBorder type="submit" className="login-submit" disabled={busy} color="#d7edc4" trailColor="#83ab78" radius={9} thickness={1.5} glow={0.45}><span>{busy ? 'Sending code…' : 'Send verification code'}</span><Icon name="arrowRight" size={19} className="login-submit-arrow" /></StarBorder>
              </form>
              <div className="login-card-footer"><span>Already at home here?</span><Link to={`/login?role=${form.role}`}>Sign in <Icon name="arrowRight" size={14} /></Link></div>
            </>
          )}
        </div>
        <p className="register-staff-note">Staff accounts are created by property owners.</p>
      </section>
    </main>
  );
}
