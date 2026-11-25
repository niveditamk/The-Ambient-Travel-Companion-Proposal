import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, UserPlus, XCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { AuthShell } from '../components/layout/AuthShell';
import { api, type AuthUser } from '../services/api';

export function UserSignupPage() {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<AuthUser['role']>('TRAVELLER');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!fullName.trim() || !email.trim()) {
      setError('Full name and email address are required.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await api.registerUser({ fullName: fullName.trim(), email: email.trim(), password, confirmPassword, role });
      navigate('/login?registered=1', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell>
      <div className="space-y-6 rounded-lg border border-[#293B50] bg-[#192B40] p-6 sm:p-8 shadow-xl">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">Create ATC Account</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Register an executive traveller, operator, or approval authority profile
          </p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200">
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="signup-name" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Full Name
            </label>
            <input
              id="signup-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Sarah Chen"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-email" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              id="signup-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="signup-role" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Account Role
            </label>
            <select
              id="signup-role"
              value={role}
              onChange={(e) => setRole(e.target.value as AuthUser['role'])}
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white focus:border-[#20C7B7] focus:outline-none"
            >
              <option value="TRAVELLER">TRAVELLER (Executive Traveller)</option>
              <option value="OPERATOR">OPERATOR (Operations Dispatch)</option>
              <option value="APPROVER">APPROVER (Approval Authority)</option>
              <option value="VIEWER">VIEWER (Audit Read-Only)</option>
            </select>
          </div>

          <div>
            <label htmlFor="signup-password" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="signup-password"
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full rounded-md border border-[#293B50] bg-[#111E30] pl-3 pr-10 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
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

          <div>
            <label htmlFor="signup-confirm" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Confirm Password
            </label>
            <input
              id="signup-confirm"
              type={showPassword ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            className="w-full"
            loading={submitting}
            leftIcon={<UserPlus className="h-4 w-4" />}
          >
            Create Account
          </Button>
        </form>

        <div className="pt-4 border-t border-[#293B50] text-center text-xs text-slate-400">
          Already registered?{' '}
          <Link to="/login" className="text-[#55A9FF] hover:text-[#20C7B7] font-semibold">
            Back to Sign In
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
