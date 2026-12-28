import clsx from 'clsx';

export type StatusType = 'active' | 'warning' | 'error' | 'inactive' | 'green' | 'amber' | 'red' | 'gray';

export interface StatusIndicatorProps {
  status: StatusType;
  label?: string;
  pulse?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  darkSurface?: boolean;
}

export function StatusIndicator({
  status,
  label,
  pulse = false,
  size = 'md',
  className,
  darkSurface = false,
}: Readonly<StatusIndicatorProps>) {
  const normalizedColor = (() => {
    switch (status) {
      case 'active':
      case 'green':
        return 'royal';
      case 'warning':
      case 'amber':
        return 'amber';
      case 'error':
      case 'red':
        return 'critical';
      case 'inactive':
      case 'gray':
      default:
        return 'slate';
    }
  })();

  const colorConfig = {
    royal: {
      dot: 'bg-[#2563EB]',
      ping: 'bg-[#7DD3FC]',
      text: darkSurface ? 'text-[#7DD3FC]' : 'text-[#2563EB]',
    },
    amber: {
      dot: 'bg-[#F59E0B]',
      ping: 'bg-[#F59E0B]',
      text: 'text-[#D97706]',
    },
    critical: {
      dot: 'bg-[#DC2626]',
      ping: 'bg-[#DC2626]',
      text: 'text-[#DC2626]',
    },
    slate: {
      dot: 'bg-[#52677D]',
      ping: 'bg-[#52677D]',
      text: darkSurface ? 'text-slate-300' : 'text-[#52677D]',
    },
  }[normalizedColor];

  const sizeConfig = {
    sm: { dot: 'h-2 w-2', text: 'text-xs' },
    md: { dot: 'h-2.5 w-2.5', text: 'text-sm' },
    lg: { dot: 'h-3.5 w-3.5', text: 'text-base font-medium' },
  }[size];

  return (
    <div className={clsx('inline-flex items-center gap-2', className)}>
      <span className={clsx('relative flex items-center justify-center', sizeConfig.dot)}>
        {pulse && normalizedColor !== 'slate' && (
          <span
            className={clsx(
              'animate-ping absolute inline-flex h-full w-full rounded-full opacity-55',
              colorConfig.ping
            )}
          />
        )}
        <span className={clsx('relative inline-flex rounded-full', sizeConfig.dot, colorConfig.dot)} />
      </span>
      {label && (
        <span className={clsx('font-medium', sizeConfig.text, darkSurface ? 'text-slate-200' : 'text-[#102A43]')}>
          {label}
        </span>
      )}
    </div>
  );
}
