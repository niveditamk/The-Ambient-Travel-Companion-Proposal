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

export function Timeline({ items, className }: Readonly<TimelineProps>) {
  const typeStyles: Record<TimelineItemType, { dot: string; ring: string }> = {
    info: { dot: 'bg-[#2563EB]', ring: 'ring-[#EAF4FF]' },
    warning: { dot: 'bg-[#F59E0B]', ring: 'ring-[#FEF3C7]' },
    danger: { dot: 'bg-[#DC2626]', ring: 'ring-[#FEE2E2]' },
    success: { dot: 'bg-[#1E40AF]', ring: 'ring-[#DBEAFE]' },
    decision: { dot: 'bg-[#2563EB]', ring: 'ring-[#EAF4FF]' },
    agent: { dot: 'bg-[#102A43]', ring: 'ring-[#EAF4FF]' },
  };

  const formatTimestamp = (ts: string | Date) => {
    if (typeof ts === 'string') return ts;
    return ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  if (!items.length) {
    return <p className="text-xs text-[#52677D] py-6 text-center">No timeline events recorded.</p>;
  }

  return (
    <div className={clsx('relative pl-4 space-y-3', className)}>
      <div className="absolute left-[22px] top-2.5 bottom-2.5 w-px bg-[#D8E5F2]" />
      {items.map((item, index) => {
        const style = typeStyles[item.type || 'info'];
        return (
          <div key={item.id ?? index} className="relative flex items-start gap-3.5">
            <div
              className={clsx(
                'relative z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ring-4 bg-white border border-[#D8E5F2]',
                style.ring
              )}
            >
              <div className={clsx('h-2 w-2 rounded-full', style.dot)} />
            </div>
            <div className="flex-1 min-w-0 bg-[#F3F8FD] border border-[#D8E5F2] rounded-lg p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#102A43]">{item.title}</span>
                <span className="text-[11px] font-mono tabular-nums text-[#52677D]">
                  {formatTimestamp(item.timestamp)}
                </span>
              </div>
              {item.badge && (
                <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-white text-[#2563EB] border border-[#D8E5F2]">
                  {item.badge}
                </span>
              )}
              {item.description && <div className="mt-1.5 text-xs text-[#52677D] leading-relaxed">{item.description}</div>}
              {item.details && <div className="mt-2 pt-2 border-t border-[#D8E5F2]">{item.details}</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
