import { ReactNode } from 'react';
import clsx from 'clsx';

export interface CardProps {
  children: ReactNode;
  className?: string;
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  variant?: 'default' | 'elevated' | 'outlined' | 'metric';
  noPadding?: boolean;
}

export function Card({
  children,
  className,
  title,
  subtitle,
  actions,
  variant = 'default',
  noPadding = false,
}: CardProps) {
  return (
    <section
      className={clsx(
        'rounded-lg border transition-colors duration-150 shadow-lg shadow-[#060B14]/35',
        variant === 'default' && 'bg-[#192B40]/95 border-[#293B50]',
        variant === 'elevated' && 'bg-[#16263A] border-[#354C67]',
        variant === 'outlined' && 'bg-[#111E30]/90 border-[#293B50]',
        variant === 'metric' && 'bg-[#192B40]/95 border-[#293B50] hover:border-[#20C7B7]/45',
        className
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#293B50] bg-[#16263A]/60 rounded-t-lg">
          <div className="min-w-0">
            {title && <h3 className="text-sm font-semibold text-[#F1F5F9] tracking-tight truncate">{title}</h3>}
            {subtitle && <p className="text-xs text-[#94A3B8] mt-0.5 leading-snug">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}
