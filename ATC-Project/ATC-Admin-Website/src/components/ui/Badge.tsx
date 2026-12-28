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
}: Readonly<BadgeProps>) {
  const variantStyles = {
    success: 'bg-[#F4E8FC] text-[#762197] border-[#D6C7EC]',
    warning: 'bg-[#FFF9F1] text-[#B45309] border-[#FFBC12]',
    danger: 'bg-[#FEF2F2] text-[#DC2626] border-[#FECACA]',
    info: 'bg-[#F4E8FC]/70 text-[#302B36] border-[#D6C7EC]',
    neutral: 'bg-[#FAF8FB] text-[#6B6275] border-[#E4DCF0]',
  };

  const dotStyles = {
    success: 'bg-[#762197]',
    warning: 'bg-[#FFBC12]',
    danger: 'bg-[#DC2626]',
    info: 'bg-[#762197]',
    neutral: 'bg-[#6B6275]',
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
          <span className={clsx('relative inline-flex rounded-full h-1.5 w-1.5', dotStyles[variant])} />
        </span>
      )}
      {children}
    </span>
  );
}
