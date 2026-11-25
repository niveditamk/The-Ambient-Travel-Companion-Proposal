import { ReactNode } from 'react';
import clsx from 'clsx';

export interface BadgeProps {
  children: ReactNode;
  variant?: 'success' | 'warning' | 'danger' | 'info' | 'neutral';
  size?: 'sm' | 'md' | 'lg';
  pulse?: boolean;
  className?: string;
}

export function Badge({
  children,
  variant = 'neutral',
  size = 'md',
  pulse = false,
  className,
}: BadgeProps) {
  const variantStyles = {
    success: 'bg-[#20C7B7]/15 text-[#20C7B7] border-[#20C7B7]/35',
    warning: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    danger: 'bg-rose-500/15 text-rose-300 border-rose-500/35',
    info: 'bg-[#55A9FF]/15 text-[#55A9FF] border-[#55A9FF]/35',
    neutral: 'bg-[#16263A] text-[#94A3B8] border-[#293B50]',
  };

  const dotStyles = {
    success: 'bg-[#20C7B7]',
    warning: 'bg-amber-400',
    danger: 'bg-rose-400',
    info: 'bg-[#55A9FF]',
    neutral: 'bg-[#94A3B8]',
  };

  const sizeStyles = {
    sm: 'text-[10px] px-2 py-0.5 gap-1.5',
    md: 'text-[11px] px-2.5 py-0.5 gap-1.5 font-medium',
    lg: 'text-xs px-3 py-1 gap-2 font-semibold',
  };

  return (
    <span
      className={clsx(
        'inline-flex items-center rounded-md border tracking-wide uppercase font-semibold whitespace-nowrap',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
    >
      {pulse && (
        <span className="relative flex h-1.5 w-1.5">
          <span className={clsx('animate-ping absolute inline-flex h-full w-full rounded-full opacity-75', dotStyles[variant])} />
          <span className={clsx('relative inline-flex rounded-full h-1.5 w-1.5', dotStyles[variant])} />
        </span>
      )}
      {children}
    </span>
  );
}
