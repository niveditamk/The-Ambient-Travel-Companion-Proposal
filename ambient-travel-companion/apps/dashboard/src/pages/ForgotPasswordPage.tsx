import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Mail, XCircle } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { AuthShell } from '../components/layout/AuthShell';
import { api } from '../services/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ message: string; resetToken?: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await api.forgotPassword(email.trim());
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not initiate password reset.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="space-y-6 rounded-lg border border-[#293B50] bg-[#192B40] p-6 sm:p-8 shadow-xl">
        <div>
          <h1 className="text-lg font-semibold text-white tracking-tight">Reset Your Password</h1>
          <p className="text-xs text-slate-400 mt-0.5">
            Enter your registered email to issue a time-limited password reset token
          </p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-md border border-rose-500/40 bg-rose-950/35 p-3 text-xs text-rose-200">
            <XCircle className="h-4 w-4 text-rose-400 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <div className="space-y-2 rounded-md border border-emerald-500/40 bg-emerald-950/35 p-3 text-xs text-emerald-200">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>{result.message}</span>
            </div>
            {result.resetToken && (
              <div className="pt-1 font-mono text-[11px] break-all">
                Token: <strong>{result.resetToken}</strong>
                <div className="mt-2">
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                    className="text-[#20C7B7] underline font-sans font-semibold"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              </div>
            )}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-300 mb-1.5">
              Email Address
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-md border border-[#293B50] bg-[#111E30] px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-[#20C7B7] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} leftIcon={<Mail className="h-4 w-4" />}>
            Request Reset Token
          </Button>
        </form>

        <div className="pt-4 border-t border-[#293B50] flex justify-between text-xs text-slate-400">
          <Link to="/login" className="text-[#55A9FF] hover:text-[#20C7B7] font-medium">
            Back to Sign In
          </Link>
          <Link to="/reset-password" className="text-[#55A9FF] hover:text-[#20C7B7] font-medium">
            Already have a token?
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
