import { Plane } from 'lucide-react';
import clsx from 'clsx';
import { resolveAirport } from './airports';

export function AirportCodeBadge({
  code,
  showCity = false,
  highlight = 'default',
  size = 'md',
}: Readonly<{
  code: string;
  showCity?: boolean;
  highlight?: 'default' | 'teal' | 'amber' | 'rose' | 'royal';
  size?: 'sm' | 'md' | 'lg';
}>) {
  const meta = resolveAirport(code);
  const borderTone =
    highlight === 'teal' || highlight === 'royal'
      ? 'border-[#2563EB]/35 bg-[#EAF4FF] text-[#1E40AF]'
      : highlight === 'amber'
      ? 'border-[#F59E0B]/45 bg-[#FFFBEB] text-[#B45309]'
      : highlight === 'rose'
      ? 'border-[#DC2626]/45 bg-[#FEF2F2] text-[#DC2626]'
      : 'border-[#D8E5F2] bg-[#F3F8FD] text-[#102A43]';

  return (
    <span
      title={`${meta.code} — ${meta.name}`}
      className={clsx(
        'inline-flex items-center gap-1.5 rounded border font-mono tracking-wider shrink-0',
        borderTone,
        size === 'sm' && 'px-1.5 py-0.5 text-[10px] font-semibold',
        size === 'md' && 'px-2 py-0.5 text-xs font-bold',
        size === 'lg' && 'px-2.5 py-1 text-sm font-bold'
      )}
    >
      <span>{meta.code}</span>
      {showCity && <span className="font-sans font-normal text-[10px] text-[#52677D]">{meta.city}</span>}
    </span>
  );
}

export function RouteCorridorBadge({
  origin,
  destination,
  disrupted = false,
  compact = false,
}: Readonly<{
  origin: string;
  destination: string;
  disrupted?: boolean;
  compact?: boolean;
}>) {
  return (
    <div className="inline-flex items-center gap-1.5 flex-wrap">
      <AirportCodeBadge code={origin} size={compact ? 'sm' : 'md'} highlight={disrupted ? 'amber' : 'royal'} />
      <span className="inline-flex items-center gap-1 text-[#2563EB]">
        <span className="h-[1px] w-3 border-b border-dotted border-[#2563EB]" />
        <Plane className="h-3 w-3" />
        <span className="h-[1px] w-3 border-b border-dotted border-[#2563EB]" />
      </span>
      <AirportCodeBadge code={destination} size={compact ? 'sm' : 'md'} highlight={disrupted ? 'rose' : 'default'} />
    </div>
  );
}
