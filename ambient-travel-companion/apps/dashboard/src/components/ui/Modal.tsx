import { ReactNode, useEffect } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  children,
  footer,
  maxWidth = 'lg',
  className,
}: ModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const maxWidthClasses = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
  }[maxWidth];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
      <div className="fixed inset-0 bg-[#070D18]/80 backdrop-blur-sm transition-opacity" onClick={onClose} />
      <div
        className={clsx(
          'relative w-full rounded-lg border border-[#293B50] bg-[#192B40] p-6 shadow-2xl z-10',
          maxWidthClasses,
          className
        )}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between pb-4 border-b border-[#293B50]">
            <div>
              {title && <h2 className="text-base font-bold text-[#F1F5F9]">{title}</h2>}
              {subtitle && <p className="text-xs text-[#94A3B8] mt-1">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-[#94A3B8] hover:text-[#F1F5F9] p-1 rounded-md hover:bg-[#16263A] transition-colors"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="py-4">{children}</div>
        {footer && <div className="pt-4 border-t border-[#293B50] flex items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}
