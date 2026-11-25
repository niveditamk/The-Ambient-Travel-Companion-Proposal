import clsx from 'clsx';

export type StatusType = 'active' | 'warning' | 'error' | 'inactive' | 'green' | 'amber' | 'red' | 'gray';

export interface StatusIndicatorProps {
  status: StatusType;
  label?: string;
  pulse?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function StatusIndicator({
  status,
  label,
  pulse = true,
  size = 'md',
  className,
}: StatusIndicatorProps) {
  const normalizedColor = (() => {
    switch (status) {
      case 'active':
      case 'green':
        return 'emerald';
      case 'warning':
      case 'amber':
        return 'amber';
      case 'error':
      case 'red':
        return 'rose';
      case 'inactive':
      case 'gray':
      default:
        return 'slate';
    }
  })();

  const colorConfig = {
    emerald: {
      dot: 'bg-[#20C7B7]',
      ping: 'bg-[#20C7B7]',
      text: 'text-[#20C7B7]',
    },
    amber: {
      dot: 'bg-amber-400',
      ping: 'bg-amber-400',
      text: 'text-amber-400',
    },
    rose: {
      dot: 'bg-rose-400',
      ping: 'bg-rose-400',
      text: 'text-rose-400',
    },
    slate: {
      dot: 'bg-slate-400',
      ping: 'bg-slate-400',
      text: 'text-slate-400',
    },
  }[normalizedColor];

  const sizeConfig = {
    sm: { dot: 'h-1.5 w-1.5', text: 'text-xs' },
    md: { dot: 'h-2.5 w-2.5', text: 'text-sm' },
    lg: { dot: 'h-3.5 w-3.5', text: 'text-base font-medium' },
  }[size];

  return (
    <div className={clsx('inline-flex items-center gap-2', className)}>
      <span className={clsx('relative flex items-center justify-center', sizeConfig.dot)}>
        {pulse && normalizedColor !== 'slate' && (
          <span
            className={clsx(
              'animate-ping absolute inline-flex h-full w-full rounded-full opacity-75',
              colorConfig.ping
            )}
          />
        )}
        <span className={clsx('relative inline-flex rounded-full', sizeConfig.dot, colorConfig.dot)} />
      </span>
      {label && <span className={clsx('font-medium', sizeConfig.text, 'text-slate-300')}>{label}</span>}
    </div>
  );
}
