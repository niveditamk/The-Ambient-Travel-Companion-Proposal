import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Compass, Eye, EyeOff, KeyRound, Lock, Mail, XCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { AuthShell } from '../components/layout/AuthShell';
import { useAuth } from '../contexts/AuthContext';

export function LoginPage() {
  const { user, login, logoutNotice } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/';
  const registeredSuccess = searchParams.get('registered') === '1';
  const resetSuccess = searchParams.get('reset') === '1';

  useEffect(() => {
    if (user) {
      navigate(from, { replace: true });
    }
  }, [user, from, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email.trim(), password, rememberMe);
      navigate(from === '/login' ? '/' : from, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed. Verify your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="space-y-6 rounded-lg border border-[#293B50] bg-[#192B40] p-6 sm:p-8 shadow-xl">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-md bg-sky-500/15 border border-sky-500/35 flex items-center justify-center lg:hidden">
            <Compass className="h-5 w-5 text-[#55A9FF]" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-white tracking-tight">ATC Executive Portal</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Sign in with your organization credentials to continue
            </p>
          </div>
        </div>

        {(logoutNotice || registeredSuccess || resetSuccess) && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>
              {registeredSuccess
                ? 'Registration complete. Sign in with your new account.'
                : resetSuccess
                ? 'Password updated. Sign in with your new credentials.'
                : logoutNotice}
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200"
          >
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Email Address
            </label>
            <div className="relative">
              <Mail className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                id="login-email"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded-md border border-[#293B50] bg-[#111E30] pl-9 pr-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:ring-2 focus:ring-[#20C7B7]/35 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label htmlFor="login-password" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="h-4 w-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-md border border-[#293B50] bg-[#111E30] pl-9 pr-10 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:ring-2 focus:ring-[#20C7B7]/35 focus:outline-none"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-white p-0.5"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div className="flex items-center justify-between text-xs pt-0.5">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="rounded border-[#293B50] bg-[#111E30] text-sky-500 focus:ring-sky-500"
              />
              Remember me (30 days)
            </label>
            <Link to="/forgot-password" className="text-[#55A9FF] hover:text-[#20C7B7] font-medium">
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
            Sign In
          </Button>
        </form>

        <div className="pt-4 border-t border-[#293B50] text-center text-xs text-slate-400">
          Don&apos;t have an account?{' '}
          <Link to="/signup" className="text-[#55A9FF] hover:text-[#20C7B7] font-semibold">
            Register an account
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
