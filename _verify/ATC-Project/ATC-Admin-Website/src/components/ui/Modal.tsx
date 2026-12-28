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
}: Readonly<ModalProps>) {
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
      <div className="fixed inset-0 bg-[#0B2239]/55 backdrop-blur-xs transition-opacity" onClick={onClose} />
      <div
        className={clsx(
          'relative w-full rounded-xl border border-[#D8E5F2] bg-white p-6 shadow-2xl z-10',
          maxWidthClasses,
          className
        )}
      >
        {(title || subtitle) && (
          <div className="flex items-start justify-between pb-4 border-b border-[#D8E5F2]">
            <div>
              {title && <h2 className="text-base font-bold text-[#102A43]">{title}</h2>}
              {subtitle && <p className="text-xs text-[#52677D] mt-1">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-[#52677D] hover:text-[#102A43] p-1 rounded-md hover:bg-[#EAF4FF] transition-colors"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        <div className="py-4 text-[#102A43]">{children}</div>
        {footer && <div className="pt-4 border-t border-[#D8E5F2] flex items-center justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}
