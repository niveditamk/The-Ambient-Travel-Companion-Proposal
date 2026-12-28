import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Mail, Plane, UserPlus, XCircle } from 'lucide-react';
import { useCustomerAuth } from '../contexts/AuthContext';
import { customerPortalApi } from '../services/api';

async function storeChromeCredential(id: string, password: string, name?: string): Promise<void> {
  try {
    const win = window as unknown as {
      PasswordCredential?: new (data: { id: string; password: string; name?: string }) => Credential;
    };
    if (win.PasswordCredential && navigator.credentials?.store) {
      await navigator.credentials.store(new win.PasswordCredential({ id, password, name: name || id }));
    }
  } catch {
    // Credential Management API is optional depending on browser security context
  }
}

function CustomerAuthSplit({
  imageSrc,
  imageAlt,
  children,
}: Readonly<{ imageSrc: string; imageAlt: string; children: React.ReactNode }>) {
  return (
    <div className="min-h-screen bg-[#FFF9F1] text-[#302B36] grid grid-cols-1 lg:grid-cols-10">
      <div className="lg:col-span-4 bg-white border-r border-[#FFE5D5] p-6 sm:p-10 flex flex-col justify-between">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#FFBC12] flex items-center justify-center">
            <Plane className="h-4.5 w-4.5 text-[#302B36]" />
          </div>
          <div>
            <div className="font-bold text-sm text-[#302B36]">Ambient Travel Companion</div>
            <div className="text-[11px] font-medium text-[#762197]">Customer Travel Portal</div>
          </div>
        </Link>
        <div className="my-auto py-6 max-w-md w-full mx-auto">{children}</div>
        <div className="text-[11px] text-[#6B6275] flex justify-between border-t border-[#FFE5D5] pt-4">
          <span>Personal Airline Companion</span>
          <Link to="/" className="font-semibold text-[#762197] hover:underline">Back to Home</Link>
        </div>
      </div>
      <div className="hidden lg:block lg:col-span-6 relative">
        <img src={imageSrc} alt={imageAlt} className="w-full h-full object-cover" />
        <div
          className="absolute inset-0"
          style={{
            background: 'linear-gradient(180deg, rgba(48,43,54,0.08) 0%, rgba(48,43,54,0.62) 100%)',
          }}
        />
        <div className="absolute bottom-10 left-10 right-10 text-white space-y-2">
          <div className="inline-block rounded-full bg-[#FFBC12] text-[#302B36] text-xs font-bold px-3 py-1">
            Personal Travel Care
          </div>
          <h2 className="text-3xl font-bold">Your Journey, Intelligently Managed</h2>
          <p className="text-sm text-[#FFF9F1] max-w-xl">
            Manage flight bookings, check connection confidence, and confirm smart rescheduling options effortlessly.
          </p>
        </div>
      </div>
    </div>
  );
}

export function CustomerLoginPage() {
  const { user, login, logoutNotice } = useCustomerAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const redirectTarget =
    searchParams.get('redirect') ||
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ||
    '/dashboard';

  const REMEMBER_CUSTOMER_KEY = 'atc_customer_remembered_email';
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_CUSTOMER_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_CUSTOMER_KEY));
    } catch {
      return false;
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      navigate(redirectTarget === '/login' || redirectTarget === '/' ? '/dashboard' : redirectTarget, { replace: true });
    }
  }, [user, redirectTarget, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowPassword(false);
    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      const loggedIn = await login(cleanEmail, password, rememberMe);
      await storeChromeCredential(cleanEmail, password, loggedIn?.name || cleanEmail);
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_CUSTOMER_KEY, cleanEmail);
        } else {
          localStorage.removeItem(REMEMBER_CUSTOMER_KEY);
        }
      } catch {
        // ignore storage errors
      }
      navigate(redirectTarget === '/login' || redirectTarget === '/' ? '/dashboard' : redirectTarget, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerAuthSplit
      imageSrc="/images/customer-sunrise-flight.svg"
      imageAlt="Commercial aircraft above warm clouds at sunrise"
    >
      <div className="space-y-5">
        <div>
          <span className="text-xs font-bold text-[#762197]">Welcome Back</span>
          <h1 className="text-2xl font-bold text-[#302B36] mt-0.5">Customer Sign In</h1>
          <p className="text-xs text-[#6B6275] mt-1">Sign in to view your upcoming flights, approvals, and concierge.</p>
        </div>

        {(logoutNotice || searchParams.get('registered') === '1' || searchParams.get('reset') === '1') && (
          <div className="rounded-xl bg-[#F4E8FC] border border-[#762197]/25 p-3 text-xs font-semibold text-[#762197] flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>
              {searchParams.get('registered') === '1'
                ? 'Account registered! You may sign in cleanly.'
                : searchParams.get('reset') === '1'
                  ? 'Password updated. Sign in with your new credentials.'
                  : logoutNotice}
            </span>
          </div>
        )}

        {error && (
          <div role="alert" className="rounded-xl bg-[#FFE5D5] border border-[#762197]/30 p-3 text-xs font-semibold text-[#302B36] flex items-center gap-2">
            <XCircle className="h-4 w-4 text-[#762197] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          name="customer-login"
          method="post"
          action="/login"
          autoComplete="on"
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-4"
        >
          <div>
            <label htmlFor="cust-login-email" className="block text-xs font-bold mb-1">Email Address</label>
            <input
              id="cust-login-email"
              name="email"
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label htmlFor="cust-login-password" className="block text-xs font-bold mb-1">Password</label>
            <div className="relative">
              <input
                id="cust-login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] pl-3.5 pr-10 py-2.5 text-sm"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-[#6B6275]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 text-[#6B6275]">
              <input type="checkbox" name="remember" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
              Remember me
            </label>
            <Link to="/forgot-password" className="font-bold text-[#762197] hover:underline">
              Forgot password?
            </Link>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#FFBC12] hover:bg-[#ECA806] text-[#302B36] font-bold text-sm py-3 flex items-center justify-center gap-2"
          >
            <KeyRound className="h-4 w-4" />
            {submitting ? 'Signing In…' : 'Sign In'}
          </button>
        </form>

        <div className="text-center text-xs text-[#6B6275] pt-2 border-t border-[#FFE5D5] space-y-2">
          <div>
            New traveller?{' '}
            <Link to="/register" className="font-bold text-[#762197] hover:underline">
              Create Customer Account
            </Link>
          </div>
          {import.meta.env.DEV && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1 text-[11px]">
              <span>Demo Email:</span>
              <button
                type="button"
                onClick={() => {
                  setEmail('customer@acme.com');
                  setPassword('');
                  setError(null);
                  document.getElementById('cust-login-password')?.focus();
                }}
                className="rounded-md border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-0.5 font-mono text-[#762197] hover:bg-[#F4E8FC]"
              >
                customer@acme.com
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('sarah.chen@acme.com');
                  setPassword('');
                  setError(null);
                  document.getElementById('cust-login-password')?.focus();
                }}
                className="rounded-md border border-[#FFE5D5] bg-[#FFF9F1] px-2 py-0.5 font-mono text-[#762197] hover:bg-[#F4E8FC]"
              >
                sarah.chen@acme.com
              </button>
            </div>
          )}
        </div>
      </div>
    </CustomerAuthSplit>
  );
}

export function CustomerRegisterPage() {
  const { register } = useCustomerAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptTerms, setAcceptTerms] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowPassword(false);
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!acceptTerms) {
      setError('Please accept the Terms of Service to register.');
      return;
    }
    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      const res = await register({
        fullName: fullName.trim(),
        email: cleanEmail,
        mobile: mobile.trim() || undefined,
        password,
        confirmPassword,
        acceptTerms,
      });
      await storeChromeCredential(cleanEmail, password, res.user?.name || fullName.trim());
      if (res.verificationToken) {
        navigate(`/dashboard?verifyHint=${encodeURIComponent(res.verificationToken)}`, { replace: true });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <CustomerAuthSplit
      imageSrc="/images/customer-sunset-horizon.svg"
      imageAlt="Golden sunset above airport boarding terminal"
    >
      <div className="space-y-4">
        <div>
          <span className="text-xs font-bold text-[#762197]">Create Personal Account</span>
          <h1 className="text-2xl font-bold text-[#302B36] mt-0.5">Customer Registration</h1>
          <p className="text-xs text-[#6B6275] mt-1">Automatically enrols your personal Traveller account cleanly.</p>
        </div>

        {error && (
          <div role="alert" className="rounded-xl bg-[#FFE5D5] border border-[#762197]/30 p-3 text-xs font-semibold text-[#302B36]">
            {error}
          </div>
        )}

        <form
          name="customer-register"
          method="post"
          action="/register"
          autoComplete="on"
          onSubmit={(e) => void handleSubmit(e)}
          className="space-y-3"
        >
          <div>
            <label htmlFor="cust-reg-name" className="block text-xs font-bold mb-1">Full Name</label>
            <input
              id="cust-reg-name"
              name="name"
              type="text"
              autoComplete="name"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ananya Sharma"
              className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="cust-reg-email" className="block text-xs font-bold mb-1">Email Address</label>
              <input
                id="cust-reg-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="ananya@example.com"
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label htmlFor="cust-reg-mobile" className="block text-xs font-bold mb-1">Mobile Number</label>
              <input
                id="cust-reg-mobile"
                name="tel"
                type="tel"
                autoComplete="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 9876543210"
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="cust-reg-password" className="block text-xs font-bold mb-1">Password</label>
            <div className="relative">
              <input
                id="cust-reg-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] pl-3 pr-10 py-2 text-sm"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-2.5 text-[#6B6275]"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="cust-reg-confirm" className="block text-xs font-bold mb-1">Confirm Password</label>
            <input
              id="cust-reg-confirm"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#6B6275]">
            <input type="checkbox" checked={acceptTerms} onChange={(e) => setAcceptTerms(e.target.checked)} />
            I accept the Customer Terms &amp; Privacy Policy
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#FFBC12] hover:bg-[#ECA806] text-[#302B36] font-bold text-sm py-3 flex items-center justify-center gap-2"
          >
            <UserPlus className="h-4 w-4" />
            {submitting ? 'Creating Account…' : 'Create Account'}
          </button>
        </form>

        <div className="text-center text-xs text-[#6B6275] pt-2 border-t border-[#FFE5D5]">
          Already registered?{' '}
          <Link to="/login" className="font-bold text-[#762197] hover:underline">
            Sign In
          </Link>
        </div>
      </div>
    </CustomerAuthSplit>
  );
}

export function CustomerVerifyEmailPage() {
  const [searchParams] = useSearchParams();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatus(null);
    try {
      const res = await customerPortalApi.verifyEmail(token.trim());
      setStatus(`${res.message} (${res.email})`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  return (
    <CustomerAuthSplit imageSrc="/images/terminal-departure.svg" imageAlt="Airport terminal concourse">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[#302B36]">Verify Email Address</h1>
        {status && <div className="rounded-xl bg-[#F4E8FC] p-3 text-xs font-semibold text-[#762197]">{status}</div>}
        {error && <div className="rounded-xl bg-[#FFE5D5] p-3 text-xs font-semibold text-[#302B36]">{error}</div>}
        <form onSubmit={(e) => void verify(e)} className="space-y-3">
          <input
            type="text"
            required
            placeholder="Paste verification token"
            value={token}
            onChange={(e) => setToken(e.target.value)}
            className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-sm font-mono"
          />
          <button type="submit" className="w-full rounded-xl bg-[#FFBC12] font-bold text-sm py-2.5 text-[#302B36]">
            Verify Email
          </button>
        </form>
      </div>
    </CustomerAuthSplit>
  );
}

export function CustomerForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [token, setToken] = useState<string | undefined>();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await customerPortalApi.forgotPassword(email.trim());
    setMsg(res.message);
    setToken(res.resetToken);
  };

  return (
    <CustomerAuthSplit imageSrc="/images/aircraft-takeoff-runway.svg" imageAlt="Passenger airliner takeoff">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[#302B36]">Forgot Password</h1>
        {msg && (
          <div className="rounded-xl bg-[#F4E8FC] p-3 text-xs text-[#762197] space-y-1">
            <div>{msg}</div>
            {token && (
              <Link to={`/reset-password?token=${encodeURIComponent(token)}`} className="font-bold underline block">
                Continue to Reset Password →
              </Link>
            )}
          </div>
        )}
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <input
            type="email"
            required
            placeholder="Registered email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2.5 text-sm"
          />
          <button type="submit" className="w-full rounded-xl bg-[#FFBC12] font-bold text-sm py-2.5 text-[#302B36] flex items-center justify-center gap-2">
            <Mail className="h-4 w-4" /> Request Reset Token
          </button>
        </form>
      </div>
    </CustomerAuthSplit>
  );
}

export function CustomerResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await customerPortalApi.resetPassword({ token, newPassword, confirmPassword });
      navigate('/login?reset=1', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    }
  };

  return (
    <CustomerAuthSplit imageSrc="/images/business-lounge-hotel.svg" imageAlt="Airport lounge departure view">
      <div className="space-y-4">
        <h1 className="text-2xl font-bold text-[#302B36]">Reset Password</h1>
        {error && <div className="rounded-xl bg-[#FFE5D5] p-3 text-xs font-semibold text-[#302B36]">{error}</div>}
        <form onSubmit={(e) => void submit(e)} className="space-y-3">
          <input type="text" required placeholder="Reset Token" value={token} onChange={(e) => setToken(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm font-mono" />
          <input type="password" name="newPassword" autoComplete="new-password" required placeholder="New Password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm" />
          <input type="password" name="confirmPassword" autoComplete="new-password" required placeholder="Confirm New Password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="w-full rounded-xl border border-[#FFE5D5] bg-[#FFF9F1] px-3 py-2 text-sm" />
          <button type="submit" className="w-full rounded-xl bg-[#FFBC12] font-bold text-sm py-2.5 text-[#302B36]">
            Update Password
          </button>
        </form>
      </div>
    </CustomerAuthSplit>
  );
}
