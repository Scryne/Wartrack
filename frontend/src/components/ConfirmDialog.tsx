import { useDialog } from '../hooks/useDialog';
import { useConfirmStore } from '../lib/confirm';

function ConfirmDialog() {
  const request = useConfirmStore((s) => s.request);
  const settle = useConfirmStore((s) => s.settle);
  const ref = useDialog<HTMLDivElement>(request !== null, () => settle(false));

  if (!request) return null;

  return (
    <div className="scrim scrim-top" onMouseDown={(e) => e.target === e.currentTarget && settle(false)}>
      <div ref={ref} className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-body">
        <h2 id="confirm-title">{request.title}</h2>
        <p id="confirm-body">{request.body}</p>
        <div className="confirm-actions">
          <button type="button" className="btn" data-autofocus onClick={() => settle(false)}>
            Vazgeç
          </button>
          <button type="button" className="btn btn-danger-solid" onClick={() => settle(true)}>
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmDialog;
