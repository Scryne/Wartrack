import { useEffect, useRef } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { toastDuration, useToastStore, type Toast, type ToastType } from '../lib/toast';

const ICONS: Record<ToastType, typeof Info> = { success: CircleCheck, error: CircleAlert, info: Info };

function ToastRow({ toast }: { toast: Toast }) {
  const dismiss = useToastStore((s) => s.dismiss);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const Icon = ICONS[toast.type];

  const start = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => dismiss(toast.id), toastDuration(toast));
  };
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    startRef.current();
    return () => clearTimeout(timer.current);
  }, []);

  // Pointing at a message or tabbing into it holds it: an undo offer that
  // expires under the pointer is no offer.
  return (
    <div
      className="toast"
      data-type={toast.type}
      onPointerEnter={() => clearTimeout(timer.current)}
      onPointerLeave={start}
      onFocus={() => clearTimeout(timer.current)}
      onBlur={start}
    >
      <Icon size={17} strokeWidth={2} aria-hidden="true" />
      <p>
        {toast.message}
        {toast.count > 1 ? <span className="toast-count"> ({toast.count} kez)</span> : null}
      </p>
      {toast.action ? (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action?.run();
            dismiss(toast.id);
          }}
        >
          {toast.action.label}
        </button>
      ) : null}
      <button type="button" className="toast-close" aria-label="Bildirimi kapat" onClick={() => dismiss(toast.id)}>
        <X size={14} strokeWidth={2} />
      </button>
    </div>
  );
}

// Both regions are always mounted: a live region that appears together with
// its first message is often not announced by screen readers.
export function ToastContainer() {
  const toasts = useToastStore((s) => s.toasts);
  return (
    <div className="toasts">
      <div role="status" aria-live="polite">
        {toasts.filter((t) => t.type !== 'error').map((toast) => (
          <ToastRow key={toast.id} toast={toast} />
        ))}
      </div>
      <div role="alert">
        {toasts.filter((t) => t.type === 'error').map((toast) => (
          <ToastRow key={toast.id} toast={toast} />
        ))}
      </div>
    </div>
  );
}
