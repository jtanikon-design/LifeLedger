import { AlertTriangle, X } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

function ConfirmModal({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger = false,
  loading = false,
  onConfirm,
  onCancel,
}) {
  const { t } = useLanguage();

  if (!open) return null;

  const resolvedTitle = title ?? t("modals.confirm.defaultTitle");
  const resolvedMessage = message ?? t("modals.confirm.defaultMessage");
  const resolvedConfirmLabel = confirmLabel ?? t("modals.confirm.confirmLabel");
  const resolvedCancelLabel = cancelLabel ?? t("modals.confirm.cancelLabel");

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
            <AlertTriangle
              size={20}
              color={danger ? "#ff7777" : "#56e6df"}
              aria-hidden="true"
            />
            <h2 id="confirm-modal-title">{resolvedTitle}</h2>
          </div>

          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !loading && onCancel?.()}
            aria-label={t("a11y.closeConfirmation")}
            disabled={loading}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </div>

        <p className="tek-confirm-message">{resolvedMessage}</p>

        <div className="tek-confirm-actions">
          <button
            type="button"
            className="tek-confirm-cancel"
            onClick={() => !loading && onCancel?.()}
            disabled={loading}
          >
            {resolvedCancelLabel}
          </button>

          <button
            type="button"
            className={`tek-confirm-submit ${danger ? "danger" : ""}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading ? t("modals.confirm.processing") : resolvedConfirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConfirmModal;
