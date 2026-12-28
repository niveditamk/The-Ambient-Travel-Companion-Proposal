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
    <AuthShell
      imageSrc="/images/business-lounge-hotel.jpg"
      imageAlt="Executive airport lounge overlooking passenger aircraft on tarmac"
      heroEyebrow="PASSWORD ROTATION"
      heroHeadline="Rotate Credentials & Revoke Prior Sessions"
      heroCaption="Applying a reset token invalidates all existing portal sessions across every active browser."
    >
      <div className="space-y-6 rounded-xl border border-[#D8E5F2] bg-white text-[#102A43] p-6 sm:p-8 shadow-xl">
        <div>
          <h1 className="text-xl font-bold text-[#102A43] tracking-tight">Set New Password</h1>
          <p className="text-xs text-[#52677D] mt-1">
            Provide your one-time token and choose a new password (all existing sessions will be revoked)
          </p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
            <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="reset-token" className="block text-xs font-semibold text-[#102A43] mb-1.5">
              Reset Token
            </label>
            <input
              id="reset-token"
              type="text"
              required
              value={token}
              onChange={(e) => setToken(e.target.value)}
              placeholder="Paste reset token"
              className="w-full rounded-lg border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] font-mono focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reset-new-password" className="block text-xs font-semibold text-[#102A43] mb-1.5">
              New Password
            </label>
            <input
              id="reset-new-password"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="reset-confirm-password" className="block text-xs font-semibold text-[#102A43] mb-1.5">
              Confirm New Password
            </label>
            <input
              id="reset-confirm-password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-lg border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} leftIcon={<KeyRound className="h-4 w-4" />}>
            Update Password
          </Button>
        </form>

        <div className="pt-4 border-t border-[#D8E5F2] text-center text-xs text-[#52677D]">
          <Link to="/login" className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold">
            Back to Sign In
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
