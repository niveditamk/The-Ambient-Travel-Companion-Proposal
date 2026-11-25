import { ReactNode } from 'react';
import clsx from 'clsx';

export type TimelineItemType = 'info' | 'warning' | 'danger' | 'success' | 'decision' | 'agent';

export interface TimelineItem {
  id: string | number;
  title: string;
  timestamp: string | Date;
  description?: ReactNode;
  type?: TimelineItemType;
  badge?: string;
  icon?: ReactNode;
  details?: ReactNode;
}

export interface TimelineProps {
  items: TimelineItem[];
  className?: string;
}

export function Timeline({ items, className }: TimelineProps) {
  const typeStyles: Record<TimelineItemType, { dot: string; ring: string }> = {
    info: { dot: 'bg-[#55A9FF]', ring: 'ring-[#55A9FF]/20' },
    warning: { dot: 'bg-amber-400', ring: 'ring-amber-500/20' },
    danger: { dot: 'bg-rose-500', ring: 'ring-rose-500/20' },
    success: { dot: 'bg-[#20C7B7]', ring: 'ring-[#20C7B7]/20' },
    decision: { dot: 'bg-[#55A9FF]', ring: 'ring-[#55A9FF]/20' },
    agent: { dot: 'bg-[#20C7B7]', ring: 'ring-[#20C7B7]/20' },
  };

  const formatTimestamp = (ts: string | Date) => {
    if (typeof ts === 'string') return ts;
    return ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!items.length) {
    return <p className="text-xs text-[#94A3B8] py-6 text-center">No timeline events recorded.</p>;
  }

  return (
    <div className={clsx('relative pl-4 space-y-3', className)}>
      <div className="absolute left-[22px] top-2.5 bottom-2.5 w-px bg-[#293B50]" />
      {items.map((item, index) => {
        const style = typeStyles[item.type || 'info'];
        return (
          <div key={item.id ?? index} className="relative flex items-start gap-3.5">
            <div
              className={clsx(
                'relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-4 bg-[#111E30]',
                style.ring
              )}
            >
              <div className={clsx('h-2 w-2 rounded-full', style.dot)} />
            </div>
            <div className="flex-1 min-w-0 bg-[#16263A] border border-[#293B50] rounded-md p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#F1F5F9]">{item.title}</span>
                <span className="text-[11px] font-mono tabular-nums text-[#94A3B8]">
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>
              {item.badge && (
                <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-[#111E30] text-[#55A9FF] border border-[#293B50]">
                  {item.badge}
                </span>
              )}
              {item.description && <div className="mt-1.5 text-xs text-[#94A3B8] leading-relaxed">{item.description}</div>}
              {item.details && <div className="mt-2 pt-2 border-t border-[#293B50]">{item.details}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
