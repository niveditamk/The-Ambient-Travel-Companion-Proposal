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
          <label htmlFor={selectId} className="block text-[12px] font-semibold text-[#102A43]">
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          <select
            id={selectId}
            ref={ref}
            className={clsx(
              'w-full appearance-none rounded-lg bg-white border text-[#102A43] text-sm py-2 pl-3 pr-9 transition-colors duration-150 cursor-pointer',
              'focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]',
              'disabled:opacity-60 disabled:bg-[#F3F8FD] disabled:cursor-not-allowed',
              error ? 'border-[#DC2626] focus:ring-[#DC2626]/25' : 'border-[#D8E5F2] hover:border-[#93C5FD]',
              className
            )}
            {...props}
          >
            {options.map((opt) => (
              <option key={opt.value} value={opt.value} disabled={opt.disabled} className="bg-white text-[#102A43]">
                {opt.label}
              </option>
            ))}
          </select>
          <div className="absolute right-3 pointer-events-none text-[#52677D]">
            <ChevronDown className="h-4 w-4" />
          </div>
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

Select.displayName = 'Select';
