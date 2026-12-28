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
}: Readonly<CardProps>) {
  return (
    <section
      className={clsx(
        'rounded-xl border transition-shadow duration-150 shadow-sm shadow-[#302B36]/5',
        variant === 'default' && 'bg-white border-[#E4DCF0]',
        variant === 'elevated' && 'bg-white border-[#D6C7EC] shadow-md shadow-[#302B36]/8',
        variant === 'outlined' && 'bg-[#FAF8FB] border-[#E4DCF0]',
        variant === 'metric' && 'bg-white border-[#E4DCF0] hover:border-[#762197]/50 hover:shadow-md',
        className
      )}
    >
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-[#E4DCF0] bg-[#F4E8FC]/45 rounded-t-xl">
          <div className="min-w-0">
            {title && <h3 className="text-[15px] font-semibold text-[#302B36] tracking-tight truncate">{title}</h3>}
            {subtitle && <p className="text-xs text-[#6B6275] mt-0.5 leading-snug">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </section>
  );
}
