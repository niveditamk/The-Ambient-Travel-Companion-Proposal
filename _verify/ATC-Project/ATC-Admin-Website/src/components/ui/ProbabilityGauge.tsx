import clsx from 'clsx';

export interface ProbabilityGaugeProps {
  value: number;
  label?: string;
  subtitle?: string;
  size?: number;
  strokeWidth?: number;
  mode?: 'probability' | 'risk';
  className?: string;
}

export function ProbabilityGauge({
  value: rawValue,
  label,
  subtitle,
  size = 108,
  strokeWidth = 7,
  mode = 'probability',
  className,
}: Readonly<ProbabilityGaugeProps>) {
  const normalizedValue = rawValue <= 1 && rawValue >= 0 ? Math.round(rawValue * 100) : Math.round(rawValue);
  const clampedValue = Math.min(100, Math.max(0, normalizedValue));

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedValue / 100) * circumference;

  const palette = (() => {
    if (mode === 'risk') {
      if (clampedValue < 30) return { stroke: '#2563EB', text: 'text-[#2563EB]' };
      if (clampedValue <= 60) return { stroke: '#F59E0B', text: 'text-[#D97706]' };
      return { stroke: '#DC2626', text: 'text-[#DC2626]' };
    }
    if (clampedValue < 30) return { stroke: '#DC2626', text: 'text-[#DC2626]' };
    if (clampedValue <= 60) return { stroke: '#F59E0B', text: 'text-[#D97706]' };
    if (clampedValue <= 85) return { stroke: '#1E40AF', text: 'text-[#1E40AF]' };
    return { stroke: '#2563EB', text: 'text-[#2563EB]' };
  })();

  return (
    <div className={clsx('flex flex-col items-center justify-center select-none', className)}>
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-label={label ? `${label}: ${clampedValue}%` : `${clampedValue}%`}>
          <circle cx={size / 2} cy={size / 2} r={radius} stroke="#D8E5F2" strokeWidth={strokeWidth} fill="transparent" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={palette.stroke}
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            fill="transparent"
            className="transition-all duration-500 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className={clsx('text-lg font-bold font-mono tabular-nums tracking-tight', palette.text)}>
            {clampedValue}%
          </span>
          {subtitle && <span className="text-[9px] text-[#52677D] font-semibold tracking-wider uppercase">{subtitle}</span>}
        </div>
      </div>

      {label && (
        <span className="mt-2 text-[11px] font-semibold text-[#102A43] uppercase tracking-wider text-center">
          {label}
        </span>
      )}
    </div>
  );
}
