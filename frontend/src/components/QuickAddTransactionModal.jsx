import { useMemo, useState } from "react";
import { Plus, Repeat, TrendingDown, TrendingUp, X } from "lucide-react";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import { translateCategory } from "../utils/localeFormat";

function QuickAddForm({ onClose }) {
  const { addTransaction, currency, lifestyleConfig } = useFinance();
  const { t } = useLanguage();

  const defaultCategory =
    lifestyleConfig.transactionCategories[3] ||
    lifestyleConfig.transactionCategories[0] ||
    "Other";

  const [form, setForm] = useState(() => ({
    title: "",
    amount: "",
    type: "expense",
    category: defaultCategory,
    date: new Date().toISOString().slice(0, 10),
    recurrenceInterval: "none",
  }));
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const availableCategories = useMemo(() => {
    const list = [...lifestyleConfig.transactionCategories];
    if (form.category && !list.includes(form.category)) {
      list.unshift(form.category);
    }
    return list;
  }, [lifestyleConfig.transactionCategories, form.category]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const numericAmount = Number(form.amount);
    if (
      !form.title.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      !form.date
    ) {
      setFormError(t("modals.quickAdd.validationError"));
      return;
    }

    setSubmitting(true);
    try {
      const saved = await addTransaction({
        title: form.title.trim(),
        amount: numericAmount,
        type: form.type,
        category: form.category,
        date: form.date,
        isRecurring: form.recurrenceInterval !== "none",
        recurrenceInterval: form.recurrenceInterval,
      });

      if (saved) {
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="tek-modal-overlay"
      onClick={() => !submitting && onClose()}
    >
      <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
        <div className="tek-modal-heading">
          <div>
            <span className="tek-section-label">{t("modals.quickAdd.eyebrow")}</span>
            <h2>{t("modals.quickAdd.title")}</h2>
          </div>
          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !submitting && onClose()}
            aria-label={t("a11y.close")}
            disabled={submitting}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {formError && (
            <p className="tek-form-error" role="alert">
              {formError}
            </p>
          )}

          <label>{t("transactions.description")}</label>
          <input
            required
            autoFocus
            type="text"
            placeholder={t("transactions.descriptionPlaceholder")}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            disabled={submitting}
          />

          <label>{t("transactions.type")}</label>
          <div className="tek-type-selector">
            <button
              type="button"
              className={form.type === "expense" ? "selected expense" : ""}
              onClick={() => setForm({ ...form, type: "expense" })}
              disabled={submitting}
            >
              <TrendingDown size={17} aria-hidden="true" /> {t("transactions.expense")}
            </button>
            <button
              type="button"
              className={form.type === "income" ? "selected income" : ""}
              onClick={() => setForm({ ...form, type: "income" })}
              disabled={submitting}
            >
              <TrendingUp size={17} aria-hidden="true" /> {t("transactions.income")}
            </button>
          </div>

          <div className="ll-modal-two-col">
            <div>
              <label>
                {t("transactions.amountWithCurrency", { currency: currency || "USD" })}
              </label>
              <input
                required
                min="0.01"
                step="any"
                type="number"
                placeholder="0.00"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                disabled={submitting}
              />
            </div>

            <div>
              <label>{t("transactions.date")}</label>
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                disabled={submitting}
              />
            </div>
          </div>

          <div className="ll-modal-two-col">
            <div>
              <label>{t("transactions.category")}</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                disabled={submitting}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, t)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="ll-label-inline">
                <Repeat size={13} aria-hidden="true" /> {t("transactions.repeat")}
              </label>
              <select
                value={form.recurrenceInterval}
                onChange={(e) =>
                  setForm({ ...form, recurrenceInterval: e.target.value })
                }
                disabled={submitting}
              >
                <option value="none">{t("transactions.oneTime")}</option>
                <option value="monthly">{t("transactions.repeatMonthly")}</option>
                <option value="weekly">{t("transactions.repeatWeekly")}</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="tek-add-button tek-submit-button"
            disabled={submitting}
          >
            <Plus size={18} aria-hidden="true" />
            {submitting ? t("modals.quickAdd.saving") : t("modals.quickAdd.saveButton")}
          </button>
        </form>
      </div>
    </div>
  );
}

function QuickAddTransactionModal({ open, onClose }) {
  if (!open) return null;
  return <QuickAddForm onClose={onClose} />;
}

export default QuickAddTransactionModal;
