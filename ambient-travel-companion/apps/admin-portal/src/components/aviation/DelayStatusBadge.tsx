import { AlertTriangle, CheckCircle2, Clock, Plane, XCircle } from 'lucide-react';
import clsx from 'clsx';

export function DelayStatusBadge({
  status,
  delayMinutes = 0,
}: Readonly<{
  status: string;
  delayMinutes?: number;
}>) {
  const norm = (status || 'SCHEDULED').toUpperCase();
  const isCancelled = norm === 'CANCELLED' || norm === 'REJECTED';
  const isDisrupted = norm === 'DISRUPTED' || (norm === 'DELAYED' && delayMinutes >= 45);
  const isDelayed = norm === 'DELAYED' || delayMinutes > 0;
  const isRecovering = norm === 'RECOVERING';
  const isExpired = norm === 'EXPIRED';

  if (isCancelled) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#DC2626]/40 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#DC2626]">
        <XCircle className="h-3 w-3 text-[#DC2626]" />
        {norm}
      </span>
    );
  }

  if (isDisrupted) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#DC2626]/40 bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#DC2626]">
        <AlertTriangle className="h-3 w-3 text-[#DC2626]" />
        {delayMinutes > 0 ? `+${delayMinutes}m CRITICAL` : 'DISRUPTED'}
      </span>
    );
  }

  if (isDelayed) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#F59E0B]/45 bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#B45309]">
        <Clock className="h-3 w-3 text-[#D97706]" />
        +{delayMinutes}m DELAYED
      </span>
    );
  }

  if (isExpired) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#CBD5E1] bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#52677D]">
        <Clock className="h-3 w-3 text-[#52677D]" />
        EXPIRED
      </span>
    );
  }

  if (isRecovering) {
    return (
      <span className="inline-flex items-center gap-1 rounded border border-[#2563EB]/35 bg-[#EAF4FF] px-2 py-0.5 text-[11px] font-mono font-semibold text-[#1E40AF]">
        <Plane className="h-3 w-3 text-[#2563EB]" />
        RECOVERING
      </span>
    );
  }

  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-mono font-semibold',
        'border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]'
      )}
    >
      <CheckCircle2 className="h-3 w-3 text-[#2563EB]" />
      {norm === 'LANDED' || norm === 'COMPLETED' ? norm : 'ON TIME'}
    </span>
  );
}
