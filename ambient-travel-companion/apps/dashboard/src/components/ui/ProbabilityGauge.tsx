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
}: ProbabilityGaugeProps) {
  const normalizedValue = rawValue <= 1 && rawValue >= 0 ? Math.round(rawValue * 100) : Math.round(rawValue);
  const clampedValue = Math.min(100, Math.max(0, normalizedValue));

  const radius = (size - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (clampedValue / 100) * circumference;

  const palette = (() => {
    if (mode === 'risk') {
      if (clampedValue < 30) return { stroke: '#20C7B7', text: 'text-[#20C7B7]' };
      if (clampedValue <= 60) return { stroke: '#f59e0b', text: 'text-amber-400' };
      return { stroke: '#f43f5e', text: 'text-rose-400' };
    }
    if (clampedValue < 30) return { stroke: '#f43f5e', text: 'text-rose-400' };
    if (clampedValue <= 60) return { stroke: '#f59e0b', text: 'text-amber-400' };
    if (clampedValue <= 85) return { stroke: '#55A9FF', text: 'text-[#55A9FF]' };
    return { stroke: '#20C7B7', text: 'text-[#20C7B7]' };
  })();

  return (
    <div className={clsx('flex flex-col items-center justify-center select-none', className)}>
      <div className="relative flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90" aria-label={label ? `${label}: ${clampedValue}%` : `${clampedValue}%`}>
          <circle cx={size / 2} cy={size / 2} r={radius} stroke="#293B50" strokeWidth={strokeWidth} fill="transparent" />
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
          {subtitle && <span className="text-[9px] text-[#94A3B8] font-semibold tracking-wider uppercase">{subtitle}</span>}
        </div>
      </div>

      {label && (
        <span className="mt-2 text-[11px] font-semibold text-[#F1F5F9] uppercase tracking-wider text-center">
          {label}
        </span>
      )}
    </div>
  );
}
