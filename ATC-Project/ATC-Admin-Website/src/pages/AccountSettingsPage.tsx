import { useState } from 'react';
import { CheckCircle2, KeyRound, ShieldCheck, XCircle } from 'lucide-react';
import { Card } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { AirportCodeBadge, AviationPageBanner } from '../components/aviation';
import { useAuth } from '../contexts/AuthContext';
import { api } from '../services/api';

export function AccountSettingsPage() {
  const { user, logout } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus(null);
    if (newPassword.length < 6) {
      setStatus({ kind: 'error', message: 'New password must be at least 6 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setStatus({ kind: 'error', message: 'New passwords do not match.' });
      return;
    }
    setLoading(true);
    try {
      const res = await api.changePassword({ currentPassword, newPassword, confirmPassword });
      setStatus({ kind: 'success', message: res.message });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setStatus({ kind: 'error', message: err instanceof Error ? err.message : 'Password change failed.' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <AviationPageBanner
        imageSrc="/images/business-lounge-hotel.jpg"
        imageAlt="Flight Operations Officer Security Desk"
        eyebrow="Flight Operations Clearance"
        title="Officer Profile, Role Authority & Session Security"
        subtitle="Manage scrypt credentials, active RBAC tokens, and Aviation Operations Centre access clearance."
        badgeText={user?.role || 'OPERATOR'}
        origin="OPS"
        destination="HQ"
      />

      <Card title="Authenticated Profile & Permissions" subtitle="Database-backed session and role authority">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[#302B36] flex items-center gap-2 flex-wrap">
              <ShieldCheck className="h-4 w-4 text-[#762197]" />
              <span>{user?.name}</span>
              <Badge variant="info">{user?.role}</Badge>
              <AirportCodeBadge code="OPS" highlight="royal" size="sm" />
            </div>
            <div className="text-xs font-mono text-[#6B6275]">{user?.email} · Flight Ops Centre Clearance</div>
          </div>
          <Button variant="danger" size="sm" onClick={() => void logout()}>
            Sign Out
          </Button>
        </div>
      </Card>

      <Card title="Change Password" subtitle="Updates your scrypt password hash and rotates active sessions">
        {status && (
          <div
            role={status.kind === 'error' ? 'alert' : 'status'}
            className={`mb-4 flex items-center gap-2 rounded-lg border p-3 text-xs ${
              status.kind === 'success'
                ? 'border-[#2563EB]/35 bg-[#EAF4FF] text-[#1E40AF]'
                : 'border-[#DC2626]/35 bg-[#FEF2F2] text-[#DC2626]'
            }`}
          >
            {status.kind === 'success' ? <CheckCircle2 className="h-4 w-4 text-[#2563EB]" /> : <XCircle className="h-4 w-4 text-[#DC2626]" />}
            <span>{status.message}</span>
          </div>
        )}
        <form onSubmit={(e) => void handleChangePassword(e)} className="space-y-4">
          <div>
            <label htmlFor="cur-pw" className="block text-[11px] font-semibold uppercase tracking-wider text-[#52677D] mb-1.5">
              Current Password
            </label>
            <input
              id="cur-pw"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="new-pw" className="block text-[11px] font-semibold uppercase tracking-wider text-[#52677D] mb-1.5">
              New Password
            </label>
            <input
              id="new-pw"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="confirm-pw" className="block text-[11px] font-semibold uppercase tracking-wider text-[#52677D] mb-1.5">
              Confirm New Password
            </label>
            <input
              id="confirm-pw"
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full rounded-md border border-[#D8E5F2] bg-white px-3 py-2 text-sm text-[#102A43] focus:border-[#2563EB] focus:outline-none"
            />
          </div>
          <Button type="submit" variant="primary" loading={loading} leftIcon={<KeyRound className="h-3.5 w-3.5" />}>
            Update Password
          </Button>
        </form>
      </Card>
    </div>
  );
}
