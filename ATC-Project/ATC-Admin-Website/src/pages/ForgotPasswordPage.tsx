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
    <AuthShell
      imageSrc="/images/aircraft-takeoff-runway.jpg"
      imageAlt="Commercial passenger airliner climbing after takeoff above sunlit runway"
      heroEyebrow="CREDENTIAL RECOVERY"
      heroHeadline="Secure Access Recovery for Aviation Operations"
      heroCaption="Request a one-time time-limited token delivered through your configured security dispatch webhook."
    >
      <div className="space-y-6 rounded-xl border border-[#D8E5F2] bg-white text-[#102A43] p-6 sm:p-8 shadow-xl">
        <div>
          <h1 className="text-xl font-bold text-[#102A43] tracking-tight">Reset Your Password</h1>
          <p className="text-xs text-[#52677D] mt-1">
            Enter your registered email to issue a time-limited password reset token
          </p>
        </div>

        {error && (
          <div role="alert" className="flex items-center gap-2 rounded-lg border border-[#DC2626]/35 bg-[#FEF2F2] p-3 text-xs text-[#DC2626]">
            <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {result && (
          <output className="block space-y-2 rounded-lg border border-[#2563EB]/35 bg-[#EAF4FF] p-3 text-xs text-[#1E40AF]">
            <div className="flex items-center gap-2 font-medium">
              <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0" />
              <span>{result.message}</span>
            </div>
            {result.resetToken && (
              <div className="pt-1 font-mono text-[11px] break-all">
                Token: <strong>{result.resetToken}</strong>
                <div className="mt-2">
                  <Link
                    to={`/reset-password?token=${encodeURIComponent(result.resetToken)}`}
                    className="text-[#2563EB] underline font-sans font-semibold"
                  >
                    Continue to Reset Password →
                  </Link>
                </div>
              </div>
            )}
          </output>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          <div>
            <label htmlFor="forgot-email" className="block text-xs font-semibold text-[#102A43] mb-1.5">
              Email Address
            </label>
            <input
              id="forgot-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full rounded-lg border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] placeholder-[#52677D]/60 focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} leftIcon={<Mail className="h-4 w-4" />}>
            Request Reset Token
          </Button>
        </form>

        <div className="pt-4 border-t border-[#D8E5F2] flex justify-between text-xs text-[#52677D]">
          <Link to="/login" className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold">
            Back to Sign In
          </Link>
          <Link to="/reset-password" className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold">
            Already have a token?
          </Link>
        </div>
      </div>
    </AuthShell>
  );
}
