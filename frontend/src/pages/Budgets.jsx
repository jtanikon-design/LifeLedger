import { useMemo, useState } from "react";
import {
  Wallet,
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Utensils,
  Car,
  ShoppingBag,
  Home,
  HeartPulse,
  Gamepad2,
  X,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { useFinance } from "../context/FinanceContext";
import {
  formatMonthLabel,
  getBudgetSpentForCurrentMonth,
  getCombinedBudgetSummary,
} from "../utils/budgetCategories";
import AppShell from "../components/AppShell";
import ConfirmModal from "../components/ConfirmModal";

const budgetIcons = {
  "food & dining": Utensils,
  "canteen & mess": Utensils,
  groceries: Utensils,
  "brunch & drinks": Utensils,
  transportation: Car,
  "campus transit": Car,
  "party transport": Car,
  shopping: ShoppingBag,
  "outfits & glam": ShoppingBag,
  "gifts & favors": ShoppingBag,
  "home & utilities": Home,
  "housing & emi": Home,
  "hostel / pg": Home,
  "venue & stay": Home,
  "health & fitness": HeartPulse,
  healthcare: HeartPulse,
  entertainment: Gamepad2,
  hangouts: Gamepad2,
  "family outings": Gamepad2,
  "spa & activities": Gamepad2,
};

const budgetColors = {
  "food & dining": "cyan",
  "canteen & mess": "cyan",
  groceries: "cyan",
  "brunch & drinks": "pink",
  transportation: "blue",
  "campus transit": "blue",
  "party transport": "blue",
  shopping: "purple",
  "outfits & glam": "purple",
  "home & utilities": "green",
  "housing & emi": "green",
  "hostel / pg": "green",
  "venue & stay": "purple",
  "health & fitness": "pink",
  healthcare: "pink",
  entertainment: "orange",
  hangouts: "orange",
  "family outings": "orange",
  "spa & activities": "orange",
};

function Budgets() {
  const {
    budgets = [],
    transactions = [],
    addBudget,
    updateBudget,
    deleteBudget,
    formatCurrency,
    currency,
    lifestyleConfig,
  } = useFinance();

  const [showModal, setShowModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);

  const selectedMonthDate = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth() + monthOffset, 1);
  }, [monthOffset]);

  const selectedMonthLabel = formatMonthLabel(
    selectedMonthDate.getFullYear(),
    selectedMonthDate.getMonth(),
    currency
  );
  const isCurrentMonth = monthOffset === 0;

  const [newBudget, setNewBudget] = useState({
    name: "",
    limit: "",
    category: "Overall",
  });

  const [editingBudget, setEditingBudget] = useState(null);
  const [editName, setEditName] = useState("");
  const [editLimit, setEditLimit] = useState("");
  const [editCategory, setEditCategory] = useState("Overall");

  const budgetCategoryOptions = useMemo(() => {
    const base = [...lifestyleConfig.budgetCategories];
    if (editCategory && !base.includes(editCategory)) {
      base.unshift(editCategory);
    }
    return base;
  }, [lifestyleConfig.budgetCategories, editCategory]);

  const budgetData = useMemo(
    () =>
      budgets.map((budget) => ({
        ...budget,
        spent: getBudgetSpentForCurrentMonth(
          budget,
          transactions,
          selectedMonthDate
        ),
      })),
    [budgets, transactions, selectedMonthDate]
  );

  const summary = useMemo(
    () => getCombinedBudgetSummary(budgets, transactions, selectedMonthDate),
    [budgets, transactions, selectedMonthDate]
  );

  const { totalBudget, totalSpent, remaining, usage, hasBothTypes } = summary;

  const overBudget = budgetData.filter(
    (item) => item.spent > item.limit
  ).length;

  const warningBudgets = budgetData.filter(
    (item) =>
      item.spent <= item.limit &&
      item.limit > 0 &&
      item.spent / item.limit >= 0.8
  ).length;

  const handleAddBudget = async (e) => {
    e.preventDefault();

    if (!newBudget.name.trim() || Number(newBudget.limit) <= 0) return;

    setSubmitting(true);
    try {
      const result = await addBudget({
        name: newBudget.name.trim(),
        category: newBudget.category,
        limit: Number(newBudget.limit),
        spent: 0,
      });

      if (result) {
        setNewBudget({
          name: "",
          limit: "",
          category: "Overall",
        });
        setShowModal(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleOpenEdit = (budget) => {
    setEditingBudget(budget);
    setEditName(budget.name || "");
    setEditLimit(String(budget.limit));
    setEditCategory(
      budget.category === "Custom" || !budget.category
        ? "Overall"
        : budget.category
    );
    setShowEditModal(true);
  };

  const handleUpdateBudget = async (e) => {
    e.preventDefault();

    if (!editingBudget || !editName.trim() || Number(editLimit) <= 0) return;

    setSubmitting(true);
    try {
      const success = await updateBudget(editingBudget.id, {
        name: editName.trim(),
        limit: Number(editLimit),
        category: editCategory,
      });

      if (success) {
        setShowEditModal(false);
        setEditingBudget(null);
        setEditName("");
        setEditLimit("");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;

    setDeleting(true);
    try {
      await deleteBudget(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell
      activePage="Budgets"
      eyebrow={`${lifestyleConfig.label.toUpperCase()} SPENDING LIMITS`}
      title="Budget Control"
      subtitle="Monitor every spending bucket against its monthly limit."
      pageClassName="tek-transactions tek-budgets"
      headerAction={
        <div className="bento-tool-row">
          <div className="ll-month-switcher" role="group" aria-label="Select budget month">
            <button
              type="button"
              className="ll-month-nav-btn"
              onClick={() => setMonthOffset((m) => m - 1)}
              aria-label="Previous month"
              title="Previous month"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="ll-month-label">{selectedMonthLabel}</span>
            <button
              type="button"
              className="ll-month-nav-btn"
              onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
              disabled={isCurrentMonth}
              aria-label="Next month"
              title="Next month"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            className="tek-add-button"
            type="button"
            onClick={() => setShowModal(true)}
          >
            <Plus size={17} /> Add Budget
          </button>
        </div>
      }
    >
      <section className="tek-budget-overview">
        <div className="tek-budget-overview-main">
          <div className="tek-budget-overview-top">
            <div>
              <span className="tek-budget-label">
                TOTAL MONTHLY BUDGET · {selectedMonthLabel.toUpperCase()}
              </span>
              <h2 className="ll-tabular">{formatCurrency(totalBudget)}</h2>
              {hasBothTypes && (
                <p className="ll-budget-note">
                  Using your Overall cap so category limits aren&apos;t double-counted.
                </p>
              )}
            </div>
            <div className="tek-budget-overview-icon">
              <Wallet size={23} />
            </div>
          </div>

          <div className="tek-budget-progress-track">
            <div
              className="tek-budget-progress-fill"
              style={{ width: `${Math.min(Math.max(usage, 0), 100)}%` }}
            />
          </div>

          <div className="tek-budget-overview-bottom">
            <span className="ll-tabular">
              {usage.toFixed(1)}% UTILIZED · {budgetData.length} ACTIVE
            </span>
            <span className="ll-tabular">
              {overBudget + warningBudgets > 0
                ? `${overBudget + warningBudgets} NEEDING ATTENTION`
                : `${formatCurrency(remaining)} AVAILABLE`}
            </span>
          </div>
        </div>

        <div className="tek-budget-overview-side">
          <div className="tek-budget-mini-stat">
            <span>{isCurrentMonth ? "SPENT THIS MONTH" : `SPENT IN ${selectedMonthLabel.toUpperCase()}`}</span>
            <strong className="ll-tabular">{formatCurrency(totalSpent)}</strong>
            <small>
              <ArrowUpRight size={13} /> UNIQUE EXPENSES
            </small>
          </div>
          <div className="tek-budget-mini-stat">
            <span>REMAINING ROOM</span>
            <strong className="ll-tabular">{formatCurrency(remaining)}</strong>
            <small>
              <ArrowDownRight size={13} /> AVAILABLE BALANCE
            </small>
          </div>
        </div>
      </section>

      <section className="tek-panel tek-budget-panel">
        <div className="tek-section-heading">
          <div>
            <span className="tek-section-eyebrow">CATEGORY LIMITS</span>
            <h2>Active Budgets</h2>
            <p>Monitor every category against its assigned spending cap.</p>
          </div>
        </div>

        <div className="tek-budget-grid">
          {budgetData.map((budget) => {
            const percentage =
              budget.limit > 0 ? (budget.spent / budget.limit) * 100 : 0;

            const isOver = percentage > 100;
            const isWarning = percentage >= 80 && !isOver;
            const categoryKey = String(budget.category || "")
              .toLowerCase()
              .trim();
            const nameKey = String(budget.name || "").toLowerCase().trim();
            const Icon =
              budgetIcons[categoryKey] || budgetIcons[nameKey] || Wallet;
            const color =
              budgetColors[categoryKey] || budgetColors[nameKey] || "cyan";

            return (
              <article className="tek-budget-card" key={budget.id}>
                <div className="tek-budget-card-top">
                  <div className={`tek-budget-category-icon ${color}`}>
                    <Icon size={20} />
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    <span
                      className={`tek-budget-status ${
                        isOver ? "danger" : isWarning ? "warning" : "safe"
                      }`}
                    >
                      {isOver
                        ? "OVER LIMIT"
                        : isWarning
                          ? "NEAR LIMIT"
                          : "ON TRACK"}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(budget)}
                      title={`Edit ${budget.name} budget`}
                      aria-label={`Edit ${budget.name} budget`}
                      className="tek-edit-button"
                    >
                      <Pencil size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingDelete(budget)}
                      title={`Delete ${budget.name} budget`}
                      aria-label={`Delete ${budget.name} budget`}
                      className="tek-delete-button"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="tek-budget-card-title">
                  <div>
                    <h3>{budget.name || "Unnamed Budget"}</h3>
                    <span>{budget.category}</span>
                  </div>
                </div>

                <div className="tek-budget-card-amounts">
                  <strong className="ll-tabular">
                    {formatCurrency(budget.spent)}
                  </strong>
                  <span className="ll-tabular">
                    of {formatCurrency(budget.limit)}
                  </span>
                </div>

                <div className="tek-budget-card-track">
                  <div
                    className={`tek-budget-card-fill ${
                      isOver ? "danger" : isWarning ? "warning" : ""
                    }`}
                    style={{
                      width: `${Math.min(Math.max(percentage, 0), 100)}%`,
                    }}
                  />
                </div>

                <div className="tek-budget-card-footer">
                  <span className="ll-tabular">
                    {percentage.toFixed(0)}% USED
                  </span>
                  <span className="ll-tabular">
                    {isOver
                      ? `${formatCurrency(budget.spent - budget.limit)} OVER`
                      : `${formatCurrency(budget.limit - budget.spent)} LEFT`}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        {budgetData.length === 0 && (
          <div className="tek-budget-empty">
            <Wallet size={34} />
            <h3>No budgets configured</h3>
            <p>
              Create your first {lifestyleConfig.label.toLowerCase()} budget to
              start tracking limits.
            </p>
          </div>
        )}
      </section>

      {/* ADD BUDGET MODAL */}
      {showModal && (
        <div
          className="tek-modal-overlay"
          onClick={() => !submitting && setShowModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-eyebrow">NEW LIMIT</span>
                <h2>Create budget</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowModal(false)}
                aria-label="Close"
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddBudget}>
              <label>Budget name</label>
              <input
                type="text"
                placeholder="e.g. Monthly Groceries or Villa Budget"
                value={newBudget.name}
                onChange={(e) =>
                  setNewBudget({ ...newBudget, name: e.target.value })
                }
                disabled={submitting}
                required
              />
              <label>Track spending for ({lifestyleConfig.label})</label>
              <select
                value={newBudget.category}
                onChange={(e) =>
                  setNewBudget({
                    ...newBudget,
                    category: e.target.value,
                  })
                }
                disabled={submitting}
              >
                {lifestyleConfig.budgetCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "Overall" ? "All expenses (Overall)" : cat}
                  </option>
                ))}
              </select>
              <label>Budget limit ({currency || "INR"})</label>
              <input
                type="number"
                min="0.01"
                step="any"
                placeholder="Enter budget amount"
                value={newBudget.limit}
                onChange={(e) =>
                  setNewBudget({ ...newBudget, limit: e.target.value })
                }
                disabled={submitting}
                required
              />

              <button
                className="tek-submit-button"
                type="submit"
                disabled={submitting}
              >
                <Plus size={17} /> {submitting ? "Creating..." : "Create Budget"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BUDGET MODAL */}
      {showEditModal && editingBudget && (
        <div
          className="tek-modal-overlay"
          onClick={() => !submitting && setShowEditModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-eyebrow">EDIT LIMIT</span>
                <h2>Edit budget</h2>
              </div>

              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowEditModal(false)}
                aria-label="Close"
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateBudget}>
              <label>Budget name</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                disabled={submitting}
                required
              />
              <label>Track spending for</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                disabled={submitting}
              >
                {budgetCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "Overall" ? "All expenses (Overall)" : cat}
                  </option>
                ))}
              </select>
              <label>New budget limit ({currency || "INR"})</label>
              <input
                type="number"
                min="0.01"
                step="any"
                placeholder="Enter new budget limit"
                value={editLimit}
                onChange={(e) => setEditLimit(e.target.value)}
                disabled={submitting}
                required
              />

              <button
                className="tek-submit-button"
                type="submit"
                disabled={submitting}
              >
                <Pencil size={17} /> {submitting ? "Saving..." : "Save Changes"}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Budget"
        message={`Delete the "${pendingDelete?.name || "selected"}" budget? Your transactions will remain intact.`}
        confirmLabel="Delete Budget"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Budgets;
