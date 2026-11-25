import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound, XCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { AuthShell } from '../components/layout/AuthShell';
import { api } from '../services/api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    try {
      await api.resetPassword({ token: token.trim(), newPassword, confirmPassword });
      navigate('/login?reset=1', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password reset failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="space-y-6 rounded-lg border border-[#293B50] bg-[#192B40] p-6 sm:p-8 shadow-xl">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">Set New Password</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Provide your one-time token and choose a new password (all existing sessions will be revoked)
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
            <label htmlFor="reset-token" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Reset Token
            </label>
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste reset token"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white font-mono focus:border-[#20C7B7] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reset-new-password" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              New Password
            </label>
            <input
              id="reset-new-password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white focus:border-[#20C7B7] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Confirm New Password
            </label>
            <input
              id="reset-confirm-password"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white focus:border-[#20C7B7] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} leftIcon={<KeyRound className="h-4 w-4" />}>
            Update Password
          </Button>
        </form>

        <div className="pt-4 border-t border-[#293B50] text-center text-xs text-slate-400">
          <Link to="/login" className="text-[#55A9FF] hover:text-[#20C7B7] font-medium">
            Back to Sign In
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
