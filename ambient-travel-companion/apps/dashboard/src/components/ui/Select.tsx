import { forwardRef, SelectHTMLAttributes } from 'react';
import clsx from 'clsx';
import { ChevronDown } from 'lucide-react';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  options: SelectOption[];
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, hint, options, className, id, ...props }, ref) => {
    const selectId = id || (label ? label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : undefined);

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label htmlFor={selectId} className="block text-[11px] font-semibold uppercase tracking-wider text-[#F1F5F9]">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          <select
            id={selectId}
            ref={ref}
            className={clsx(
              'w-full appearance-none rounded-md bg-[#111E30] border text-[#F1F5F9] text-sm py-2 pl-3 pr-9 transition-colors duration-150 cursor-pointer',
              'focus:outline-none focus:ring-2 focus:ring-[#20C7B7]/35 focus:border-[#20C7B7]',
              'disabled:opacity-50 disabled:bg-[#0B1220] disabled:cursor-not-allowed',
              error ? 'border-rose-500/80 focus:ring-rose-500/35' : 'border-[#293B50] hover:border-[#3A526E]',
              className
            )}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled} className="bg-[#111E30] text-[#F1F5F9]">
                {opt.label}
              </option>
            ))}
          </select>
          <div className="absolute right-3 pointer-events-none text-[#94A3B8]">
            <ChevronDown className="h-4 w-4" />
          </div>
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

Select.displayName = 'Select';
