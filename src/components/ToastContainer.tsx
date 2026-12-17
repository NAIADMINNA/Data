import { CheckCircle2, Info, Trash2, Undo2, X } from 'lucide-react';
import { ToastMessage } from '../types';

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const ACCENT: Record<ToastMessage['variant'], string> = {
  success: 'bg-emerald-500',
  info: 'bg-blue-500',
  danger: 'bg-red-500',
};

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  return (
    <div
      aria-live="polite"
      className="no-print fixed top-[4.5rem] right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
    >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className="animate-toast-in pointer-events-auto relative overflow-hidden flex items-start gap-2.5 bg-white border border-slate-200 rounded-xl pl-4 pr-3 py-3 shadow-[0_8px_28px_-10px_rgba(15,23,42,0.28)]"
          >
            <span
              aria-hidden="true"
              className={`absolute left-0 top-0 bottom-0 w-1 ${ACCENT[toast.variant]}`}
            />
            {toast.variant === 'success' && (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {toast.variant === 'info' && (
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            {toast.variant === 'danger' && (
              <Trash2 className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <div className="flex-1 min-w-0">
              <p className="text-sm text-slate-800 leading-snug">{toast.title}</p>
              {toast.action && (
                <button
                  type="button"
                  onClick={() => {
                    toast.action?.onClick();
                    onDismiss(toast.id);
                  }}
                  className="mt-1.5 inline-flex items-center gap-1 font-heading text-xs font-semibold text-blue-700 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Undo2 className="w-3 h-3" aria-hidden="true" />
                  {toast.action.label}
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              aria-label="ปิดการแจ้งเตือน"
              className="text-slate-400 hover:text-slate-600 p-0.5 rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
    </div>
  );
}
