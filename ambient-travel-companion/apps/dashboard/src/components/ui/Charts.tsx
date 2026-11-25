import { useState } from 'react';
import clsx from 'clsx';

export interface BarDatum {
  label: string;
  value: number;
  secondaryValue?: number;
  hint?: string;
  tone?: 'sky' | 'emerald' | 'amber' | 'rose' | 'indigo';
}

const TONE_HEX: Record<NonNullable<BarDatum['tone']>, string> = {
  sky: '#55A9FF',
  emerald: '#20C7B7',
  amber: '#f59e0b',
  rose: '#f43f5e',
  indigo: '#55A9FF',
};

/** Responsive accessible SVG bar distribution chart with interactive hover readout. */
export function BarDistributionChart({
  data,
  unit = '',
  height = 170,
  emptyLabel = 'No telemetry recorded yet',
  ariaLabel = 'Distribution chart',
}: {
  data: BarDatum[];
  unit?: string;
  height?: number;
  emptyLabel?: string;
  ariaLabel?: string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!data.length || data.every((d) => d.value === 0)) {
    return (
      <div className="flex items-center justify-center rounded-md border border-dashed border-[#293B50] bg-[#111E30] text-xs text-[#94A3B8] py-10">
        {emptyLabel}
      </div>
    );
  }

  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-2.5" role="region" aria-label={ariaLabel}>
      <div className="h-5 flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
        <span>
          {hoveredIdx !== null && data[hoveredIdx]
            ? `${data[hoveredIdx]!.label}: ${data[hoveredIdx]!.value}${unit}${
                data[hoveredIdx]!.hint ? ` — ${data[hoveredIdx]!.hint}` : ''
              }`
            : 'Hover a column for exact metric breakdown'}
        </span>
        <span className="tabular-nums">
          Max: {maxVal}
          {unit}
        </span>
      </div>

      <div className="w-full flex items-end gap-3 pt-2 pb-1 px-2 rounded-md bg-[#111E30] border border-[#293B50]" style={{ height }}>
        {data.map((item, idx) => {
          const pct = Math.max(6, Math.round((item.value / maxVal) * 100));
          const fill = TONE_HEX[item.tone || 'sky'];
          const active = hoveredIdx === idx;
          return (
            <button
              key={item.label}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              aria-label={`${item.label}: ${item.value}${unit}`}
              className="flex-1 min-w-0 h-full flex flex-col justify-end items-center gap-1.5 group focus:outline-none"
            >
              <span className="text-[11px] font-mono tabular-nums text-[#F1F5F9]">
                {item.value}
                {unit}
              </span>
              <div className="w-full max-w-[44px] flex-1 flex items-end">
                <div
                  className={clsx(
                    'w-full rounded-t transition-all duration-300',
                    active ? 'opacity-100 ring-1 ring-[#F1F5F9]/40' : 'opacity-85 hover:opacity-100'
                  )}
                  style={{ height: `${pct}%`, backgroundColor: fill }}
                />
              </div>
              <span className="text-[10px] font-medium text-[#94A3B8] truncate w-full text-center">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Precision horizontal comparison bars. */
export function HorizontalComparisonChart({
  data,
  maxOverride,
  unit = '',
  emptyLabel = 'No comparison data available',
}: {
  data: Array<{ label: string; value: number; meta?: string; tone?: BarDatum['tone'] }>;
  maxOverride?: number;
  unit?: string;
  emptyLabel?: string;
}) {
  if (!data.length) {
    return (
      <div className="flex items-center justify-center rounded-md border border-dashed border-[#293B50] bg-[#111E30] text-xs text-[#94A3B8] py-8">
        {emptyLabel}
      </div>
    );
  }

  const maxVal = maxOverride ?? Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="space-y-2.5">
      {data.map((item) => {
        const widthPct = Math.min(100, Math.max(2, Math.round((item.value / maxVal) * 100)));
        const fill = TONE_HEX[item.tone || 'sky'];
        return (
          <div key={item.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs gap-2">
              <span className="font-medium text-[#F1F5F9] truncate">{item.label}</span>
              <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums text-[11px]">
                {item.meta && <span className="text-[#94A3B8]">{item.meta}</span>}
                <span className="font-semibold text-[#F1F5F9]">
                  {item.value}
                  {unit}
                </span>
              </div>
            </div>
            <div className="h-2 w-full rounded bg-[#111E30] overflow-hidden border border-[#293B50]/60">
              <div className="h-full rounded transition-all duration-500" style={{ width: `${widthPct}%`, backgroundColor: fill }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
