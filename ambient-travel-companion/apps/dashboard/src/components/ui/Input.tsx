import { forwardRef, InputHTMLAttributes, ReactNode } from 'react';
import clsx from 'clsx';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, leftIcon, rightIcon, className, id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={inputId} className="block text-[11px] font-semibold uppercase tracking-wider text-[#F1F5F9]">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3 flex items-center pointer-events-none text-[#94A3B8]">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            aria-invalid={error ? 'true' : undefined}
            className={clsx(
              'w-full rounded-md bg-[#111E30] border text-[#F1F5F9] placeholder-[#94A3B8]/70 text-sm py-2 transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-[#20C7B7]/35 focus:border-[#20C7B7]',
              'disabled:opacity-50 disabled:bg-[#0B1220] disabled:cursor-not-allowed',
              leftIcon ? 'pl-9' : 'pl-3',
              rightIcon ? 'pr-9' : 'pr-3',
              error ? 'border-rose-500/80 focus:ring-rose-500/35' : 'border-[#293B50] hover:border-[#3A526E]',
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 flex items-center text-[#94A3B8]">{rightIcon}</div>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-xs font-medium text-rose-400">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[#94A3B8]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

export function Label({ children, className, htmlFor }: { children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <label
      htmlFor={htmlFor}
      className={clsx('block text-[11px] font-semibold uppercase tracking-wider text-[#F1F5F9] mb-1.5', className)}
    >
      {children}
    </label>
  );
}
