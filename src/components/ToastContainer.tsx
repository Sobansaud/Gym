import { CheckCircle2, Info, AlertCircle, X, AlertTriangle } from 'lucide-react';
import { ToastMessage } from '../types/gym';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
    >
      {toasts.map((toast) => {
        const icon =
          toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-red-400 shrink-0" />
          ) : toast.type === 'warning' ? (
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
          ) : (
            <Info className="w-5 h-5 text-orange-400 shrink-0" />
          );

        const borderClass =
          toast.type === 'success'
            ? 'border-emerald-500/30'
            : toast.type === 'error'
              ? 'border-red-500/30'
              : toast.type === 'warning'
                ? 'border-amber-500/30'
                : 'border-orange-500/30';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto bg-[#16191F] border ${borderClass} rounded-xl p-3.5 shadow-xl flex items-start gap-3 transition-all`}
          >
            {icon}
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium text-gray-100">{toast.title}</p>
              {toast.message && (
                <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{toast.message}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="text-gray-500 hover:text-gray-200 p-1 rounded-md transition-colors cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
