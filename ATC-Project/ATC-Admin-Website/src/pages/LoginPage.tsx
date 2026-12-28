import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, Lock, Mail, XCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { AuthShell } from '../components/layout/AuthShell';
import { useAuth } from '../contexts/AuthContext';
import { resolvePortalRedirect } from '../components/routing/RoleGuard';
import { api } from '../services/api';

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

export function LoginPage() {
  const { user, login, logoutNotice, refreshSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const REMEMBER_EMAIL_KEY = 'atc_admin_remembered_email';
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBER_EMAIL_KEY) || '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => {
    try {
      return Boolean(localStorage.getItem(REMEMBER_EMAIL_KEY));
    } catch {
      return false;
    }
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const registeredSuccess = searchParams.get('registered') === '1';
  const resetSuccess = searchParams.get('reset') === '1';

  useEffect(() => {
    if (user) {
      navigate(resolvePortalRedirect(user.role, from), { replace: true });
    }
  }, [user, from, navigate]);

  useEffect(() => {
    let active = true;
    api.getSetupStatus?.()
      .then((res) => {
        if (active && res?.needsInitialAdmin) setNeedsSetup(true);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleBootstrap = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowPassword(false);
    if (!fullName.trim() || !email.trim() || password.length < 8) {
      setError('Full name, email, and an administrator password (min 8 chars) are required.');
      return;
    }
    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      await api.bootstrapAdmin({ fullName: fullName.trim(), email: cleanEmail, password });
      setNeedsSetup(false);
      await storeChromeCredential(cleanEmail, password, fullName.trim());
      const refreshed = await refreshSession();
      navigate(resolvePortalRedirect(refreshed?.role ?? 'ADMIN', from), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Initial administrator setup failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setShowPassword(false);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      const cleanEmail = email.trim();
      const loggedIn = await login(cleanEmail, password, rememberMe);
      await storeChromeCredential(cleanEmail, password, loggedIn.name || cleanEmail);
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBER_EMAIL_KEY, cleanEmail);
        } else {
          localStorage.removeItem(REMEMBER_EMAIL_KEY);
        }
      } catch {
        // ignore storage errors
      }
      navigate(resolvePortalRedirect(loggedIn.role, from), { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      imageSrc="/images/login-aircraft-sky.jpg"
      imageAlt="Commercial passenger aircraft flying above bright white clouds in a blue sky"
    >
      <div className="space-y-6 rounded-2xl border border-[#E6D5F5] bg-white text-[#302B36] p-6 sm:p-8 shadow-xl">
        <div>
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#762197] font-semibold">
            Authorized Staff Sign In
          </span>
          <h1 className="text-2xl font-bold text-[#302B36] tracking-tight mt-0.5">ATC Admin Operations Portal</h1>
          <p className="text-xs text-[#6B6275] mt-1">
            Restricted to authorized enterprise administrators, approvers, operators, and auditors.
          </p>
        </div>

        {(logoutNotice || registeredSuccess || resetSuccess) && (
          <output className="flex items-center gap-2 rounded-lg border border-[#762197]/30 bg-[#F4E8FC] p-3 text-xs text-[#762197] font-medium">
            <CheckCircle2 className="h-4 w-4 text-[#762197] shrink-0" />
            <span>
              {registeredSuccess
                ? 'Registration complete. Sign in with your new account.'
                : resetSuccess
                ? 'Password updated. Sign in with your new credentials.'
                : logoutNotice}
            </span>
          </output>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]"
          >
            <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          name="admin-login"
          method="post"
          action="/login"
          autoComplete="on"
          onSubmit={(e) => void (needsSetup ? handleBootstrap(e) : handleSubmit(e))}
          className="space-y-4"
        >
          {needsSetup && (
            <div className="rounded-lg border border-[#762197]/30 bg-[#F4E8FC] p-3.5 text-xs text-[#302B36] space-y-2">
              <div className="font-semibold text-[#762197]">First-Time Production Setup</div>
              <p className="text-[#6B6275]">
                Fresh local database detected (zero default passwords). Enter your name, email, and an 8+ character password below to create your administrator account.
              </p>
              <div>
                <label htmlFor="setup-name" className="block text-[11px] font-semibold uppercase tracking-wider text-[#302B36] mb-1">
                  Administrator Full Name *
                </label>
                <input
                  id="setup-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enterprise Admin"
                  className="w-full rounded-lg border border-[#E6D5F5] bg-white px-3 py-2 text-sm text-[#302B36] placeholder-[#6B6275]/60 focus:border-[#762197] focus:outline-none"
                />
              </div>
            </div>
          )}

          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[#302B36] mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-[#6B6275] absolute left-3 top-2.5 pointer-events-none" />
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="username"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-lg border border-[#E6D5F5] bg-white pl-9 pr-3 py-2 text-sm text-[#302B36] placeholder-[#6B6275]/60 focus:border-[#762197] focus:ring-2 focus:ring-[#762197]/25 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#302B36] mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-[#6B6275] absolute left-3 top-2.5 pointer-events-none" />
              <input
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-lg border border-[#E6D5F5] bg-white pl-9 pr-10 py-2 text-sm text-[#302B36] placeholder-[#6B6275]/60 focus:border-[#762197] focus:ring-2 focus:ring-[#762197]/25 focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-2 text-[#6B6275] hover:text-[#302B36] p-0.5"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            <label className="flex items-center gap-2 text-[#6B6275] cursor-pointer select-none">
              <input
                type="checkbox"
                name="remember"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[#E6D5F5] text-[#762197] focus:ring-[#762197]"
              />
              Remember me (30 days)
            </label>
            <Link to="/forgot-password" className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold">
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            loading={submitting}
            leftIcon={<KeyRound className="h-4 w-4" />}
          >
            {needsSetup ? 'Create Admin Account & Sign In' : 'Sign In'}
          </Button>
        </form>

        <div className="pt-4 border-t border-[#E6D5F5] text-center text-[11px] text-[#6B6275] space-y-2">
          <div>Staff access only. Customer credentials are not authorized on this website.</div>
          {import.meta.env.DEV && (
            <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
              <span className="text-[#6B6275]">Staff Email:</span>
              <button
                type="button"
                onClick={() => {
                  setEmail('admin@acme.com');
                  setPassword('');
                  setError(null);
                  document.getElementById('login-password')?.focus();
                }}
                className="rounded-md border border-[#E6D5F5] bg-[#F4E8FC]/60 px-2 py-0.5 font-mono text-[11px] text-[#762197] hover:bg-[#F4E8FC]"
              >
                admin@acme.com
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail('approver@acme.com');
                  setPassword('');
                  setError(null);
                  document.getElementById('login-password')?.focus();
                }}
                className="rounded-md border border-[#E6D5F5] bg-[#F4E8FC]/60 px-2 py-0.5 font-mono text-[11px] text-[#762197] hover:bg-[#F4E8FC]"
              >
                approver@acme.com
              </button>
            </div>
          )}
        </div>
      </div>
    </AuthShell>
  );
}
