import { AlertTriangle, X } from "lucide-react";

function ConfirmModal({
  open,
  title = "Confirm Action",
  message = "Are you sure you want to continue?",
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  if (!open) return null;

  return (
    <div
      className="tek-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={() => !loading && onCancel?.()}
    >
      <div className="tek-modal tek-confirm-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tek-modal-heading">
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <AlertTriangle size={20} color={danger ? "#ff7777" : "#56e6df"} />
            <h2 id="confirm-modal-title">{title}</h2>
          </div>

          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !loading && onCancel?.()}
            aria-label="Close confirmation"
            disabled={loading}
          >
            <X size={19} />
          </button>
        </div>

        <p className="tek-confirm-message">{message}</p>

        <div className="tek-confirm-actions">
          <button
            type="button"
            className="tek-confirm-cancel"
            onClick={() => !loading && onCancel?.()}
            disabled={loading}
          >
            {cancelLabel}
          </button>

          <button
            type="button"
            className={`tek-confirm-submit ${danger ? "danger" : ""}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
