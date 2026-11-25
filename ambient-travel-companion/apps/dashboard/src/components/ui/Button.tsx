import { ButtonHTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';
import { Loader2 } from 'lucide-react';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  children: ReactNode;
  variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled,
  leftIcon,
  rightIcon,
  className,
  ...props
}: ButtonProps) {
  const variantStyles = {
    primary:
      'bg-[#20C7B7] hover:bg-[#2AD8C7] active:bg-[#19B1A2] text-[#0B1220] border border-[#20C7B7]/60 focus-visible:ring-[#20C7B7]',
    secondary:
      'bg-[#16263A] hover:bg-[#1D314A] text-[#F1F5F9] border border-[#293B50] hover:border-[#55A9FF]/50 focus-visible:ring-[#55A9FF]',
    danger:
      'bg-rose-600 hover:bg-rose-500 active:bg-rose-700 text-white border border-rose-500/50 focus-visible:ring-rose-400',
    success:
      'bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white border border-emerald-500/50 focus-visible:ring-emerald-400',
    ghost:
      'bg-transparent hover:bg-[#16263A] text-[#94A3B8] hover:text-[#F1F5F9] border border-transparent focus-visible:ring-[#55A9FF]',
    outline:
      'bg-[#111E30]/70 hover:bg-[#16263A] text-[#F1F5F9] border border-[#293B50] hover:border-[#55A9FF]/50 focus-visible:ring-[#55A9FF]',
  };

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 rounded-md font-semibold',
    md: 'text-xs px-3.5 py-2 gap-2 rounded-md font-semibold',
    lg: 'text-sm px-5 py-2.5 gap-2 rounded-md font-semibold',
  };

  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B1220] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer select-none whitespace-nowrap',
        variantStyles[variant],
        sizeStyles[size],
        className
      )}
      {...props}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-current shrink-0" />
      ) : (
        leftIcon && <span className="inline-flex shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && <span className="inline-flex shrink-0">{rightIcon}</span>}
    </button>
  );
}
