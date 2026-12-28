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
      'bg-[#FFBC12] hover:bg-[#ECA806] active:bg-[#D99B04] text-[#302B36] border border-[#FFBC12] shadow-sm font-bold focus-visible:ring-[#762197]',
    success:
      'bg-[#762197] hover:bg-[#5E1979] active:bg-[#4B1261] text-white border border-[#762197] shadow-sm focus-visible:ring-[#762197]',
    secondary:
      'bg-[#F4E8FC] hover:bg-[#EAD6FA] text-[#302B36] border border-[#DFC6F5] focus-visible:ring-[#762197]',
    danger:
      'bg-[#FFE5D5] hover:bg-[#FFD4BC] text-[#302B36] border border-[#762197]/35 focus-visible:ring-[#762197]',
    ghost:
      'bg-transparent hover:bg-[#F4E8FC] text-[#6B6275] hover:text-[#302B36] border border-transparent focus-visible:ring-[#762197]',
    outline:
      'bg-white hover:bg-[#F4E8FC]/60 text-[#302B36] border border-[#DFC6F5] hover:border-[#762197] focus-visible:ring-[#762197]',
  };

  const sizeStyles = {
    sm: 'text-xs px-3 py-1.5 gap-1.5 rounded-lg font-semibold',
    md: 'text-xs px-3.5 py-2 gap-2 rounded-lg font-semibold',
    lg: 'text-sm px-5 py-2.5 gap-2 rounded-lg font-semibold',
  };

  return (
    <button
      disabled={disabled || loading}
      className={clsx(
        'inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8FB] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer select-none whitespace-nowrap',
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
