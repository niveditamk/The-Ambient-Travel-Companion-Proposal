import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { CheckCircle2, Info, X, XCircle } from 'lucide-react';
import clsx from 'clsx';

export interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  message?: string;
}

interface ToastContextValue {
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (toast: Omit<ToastItem, 'id'>) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => removeToast(id), 4500);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((t) => (
          <output
            key={t.id}
            className={clsx(
              'pointer-events-auto flex items-start gap-2.5 rounded-lg border p-3.5 shadow-lg bg-white text-xs',
              t.kind === 'success' && 'border-[#2563EB] text-[#102A43]',
              t.kind === 'error' && 'border-[#DC2626] text-[#102A43]',
              t.kind === 'info' && 'border-[#7DD3FC] text-[#102A43]'
            )}
          >
            {t.kind === 'success' && <CheckCircle2 className="h-4 w-4 text-[#2563EB] shrink-0 mt-0.5" />}
            {t.kind === 'error' && <XCircle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />}
            {t.kind === 'info' && <Info className="h-4 w-4 text-[#1E40AF] shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[#102A43]">{t.title}</div>
              {t.message && <div className="text-[#52677D] mt-0.5 leading-snug">{t.message}</div>}
            </div>
            <button
              type="button"
              onClick={() => removeToast(t.id)}
              aria-label="Dismiss notification"
              className="text-[#52677D] hover:text-[#102A43] p-0.5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </output>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useOptionalToast(): ToastContextValue | null {
  return useContext(ToastContext);
}
