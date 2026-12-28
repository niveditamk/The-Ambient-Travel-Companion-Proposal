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
          <label htmlFor={inputId} className="block text-[12px] font-semibold text-[#102A43]">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="absolute left-3 flex items-center pointer-events-none text-[#52677D]">
              {leftIcon}
            </div>
          )}
          <input
            id={inputId}
            ref={ref}
            aria-invalid={error ? 'true' : undefined}
            className={clsx(
              'w-full rounded-lg bg-white border text-[#102A43] placeholder-[#52677D]/70 text-sm py-2 transition-colors duration-150',
              'focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]',
              'disabled:opacity-60 disabled:bg-[#F3F8FD] disabled:cursor-not-allowed',
              leftIcon ? 'pl-9' : 'pl-3',
              rightIcon ? 'pr-9' : 'pr-3',
              error ? 'border-[#DC2626] focus:ring-[#DC2626]/25' : 'border-[#D8E5F2] hover:border-[#93C5FD]',
              className
            )}
            {...props}
          />
          {rightIcon && (
            <div className="absolute right-3 flex items-center text-[#52677D]">{rightIcon}</div>
          )}
        </div>
        {error ? (
          <p role="alert" className="text-xs font-medium text-[#DC2626]">
            {error}
          </p>
        ) : hint ? (
          <p className="text-xs text-[#52677D]">{hint}</p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = 'Input';

export function Label({ children, className, htmlFor }: Readonly<{ children: ReactNode; className?: string; htmlFor?: string }>) {
  return (
    <label
      htmlFor={htmlFor}
      className={clsx('block text-[12px] font-semibold text-[#102A43] mb-1.5', className)}
    >
      {children}
    </label>
  );
}
