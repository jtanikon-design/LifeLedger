import { useMemo, useState } from "react";
import { Plus, Repeat, TrendingDown, TrendingUp, X } from "lucide-react";
import { useFinance } from "../context/FinanceContext";

function QuickAddForm({ onClose }) {
  const { addTransaction, currency, lifestyleConfig } = useFinance();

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
      setFormError("Please enter a description, positive amount, and date.");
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
            <span className="tek-section-label">QUICK ENTRY</span>
            <h2>Add transaction</h2>
          </div>
          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !submitting && onClose()}
            aria-label="Close"
            disabled={submitting}
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          {formError && <p className="tek-form-error">{formError}</p>}

          <label>Description</label>
          <input
            required
            autoFocus
            type="text"
            placeholder="e.g. Morning coffee, Rent, Monthly salary"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            disabled={submitting}
          />

          <label>Type</label>
          <div className="tek-type-selector">
            <button
              type="button"
              className={form.type === "expense" ? "selected expense" : ""}
              onClick={() => setForm({ ...form, type: "expense" })}
              disabled={submitting}
            >
              <TrendingDown size={17} /> Expense
            </button>
            <button
              type="button"
              className={form.type === "income" ? "selected income" : ""}
              onClick={() => setForm({ ...form, type: "income" })}
              disabled={submitting}
            >
              <TrendingUp size={17} /> Income
            </button>
          </div>

          <div className="ll-modal-two-col">
            <div>
              <label>Amount ({currency || "USD"})</label>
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
              <label>Date</label>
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
              <label>Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                disabled={submitting}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="ll-label-inline">
                <Repeat size={13} /> Repeat
              </label>
              <select
                value={form.recurrenceInterval}
                onChange={(e) =>
                  setForm({ ...form, recurrenceInterval: e.target.value })
                }
                disabled={submitting}
              >
                <option value="none">One-time</option>
                <option value="monthly">Repeat monthly</option>
                <option value="weekly">Repeat weekly</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            className="tek-add-button tek-submit-button"
            disabled={submitting}
          >
            <Plus size={18} />
            {submitting ? "Saving..." : "Save transaction"}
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
