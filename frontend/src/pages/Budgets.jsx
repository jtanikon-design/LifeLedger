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
import { useLanguage } from "../context/LanguageContext";
import {
  formatMonthLabel,
  getBudgetSpentForCurrentMonth,
  getCombinedBudgetSummary,
} from "../utils/budgetCategories";
import {
  translateCategory,
  translateLifestyleField,
} from "../utils/localeFormat";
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
    lifestyleMode,
    lifestyleConfig,
  } = useFinance();
  const { t, locale } = useLanguage();

  const localizedModeLabel = translateLifestyleField(
    lifestyleMode,
    "label",
    t,
    lifestyleConfig.label
  );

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
    locale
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
      eyebrow={t("budgets.spendingLimitsEyebrow", { mode: localizedModeLabel })}
      title={t("budgets.controlTitle")}
      subtitle={t("budgets.controlSubtitle")}
      pageClassName="tek-transactions tek-budgets"
      headerAction={
        <div className="bento-tool-row">
          <div
            className="ll-month-switcher"
            role="group"
            aria-label={t("budgets.selectMonthAria")}
          >
            <button
              type="button"
              className="ll-month-nav-btn"
              onClick={() => setMonthOffset((m) => m - 1)}
              aria-label={t("dashboard.previousMonth")}
              title={t("dashboard.previousMonth")}
            >
              <ChevronLeft size={14} />
            </button>
            <span className="ll-month-label">{selectedMonthLabel}</span>
            <button
              type="button"
              className="ll-month-nav-btn"
              onClick={() => setMonthOffset((m) => Math.min(0, m + 1))}
              disabled={isCurrentMonth}
              aria-label={t("dashboard.nextMonth")}
              title={t("dashboard.nextMonth")}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            className="tek-add-button"
            type="button"
            onClick={() => setShowModal(true)}
          >
            <Plus size={17} /> {t("budgets.addBudget")}
          </button>
        </div>
      }
    >
      <section className="tek-budget-overview">
        <div className="tek-budget-overview-main">
          <div className="tek-budget-overview-top">
            <div>
              <span className="tek-budget-label">
                {t("budgets.totalMonthlyBudgetFor", {
                  month: selectedMonthLabel,
                })}
              </span>
              <h2 className="ll-tabular">{formatCurrency(totalBudget)}</h2>
              {hasBothTypes && (
                <p className="ll-budget-note">{t("budgets.overallDedupeNote")}</p>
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
              {t("budgets.utilizedActive", {
                percent: usage.toFixed(1),
                count: budgetData.length,
              })}
            </span>
            <span className="ll-tabular">
              {overBudget + warningBudgets > 0
                ? t("budgets.needingAttention", {
                    count: overBudget + warningBudgets,
                  })
                : t("budgets.availableAmount", {
                    amount: formatCurrency(remaining),
                  })}
            </span>
          </div>
        </div>

        <div className="tek-budget-overview-side">
          <div className="tek-budget-mini-stat">
            <span>
              {isCurrentMonth
                ? t("budgets.spentThisMonth")
                : t("budgets.spentInMonth", { month: selectedMonthLabel })}
            </span>
            <strong className="ll-tabular">{formatCurrency(totalSpent)}</strong>
            <small>
              <ArrowUpRight size={13} /> {t("budgets.uniqueExpenses")}
            </small>
          </div>
          <div className="tek-budget-mini-stat">
            <span>{t("budgets.remainingRoom")}</span>
            <strong className="ll-tabular">{formatCurrency(remaining)}</strong>
            <small>
              <ArrowDownRight size={13} /> {t("budgets.availableBalance")}
            </small>
          </div>
        </div>
      </section>

      <section className="tek-panel tek-budget-panel">
        <div className="tek-section-heading">
          <div>
            <span className="tek-section-eyebrow">
              {t("budgets.categoryLimitsEyebrow")}
            </span>
            <h2>{t("budgets.activeBudgets")}</h2>
            <p>{t("budgets.activeBudgetsSubtitle")}</p>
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
            const budgetDisplayName = budget.name || t("budgets.unnamedBudget");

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
                        ? t("budgets.overLimitTag")
                        : isWarning
                          ? t("budgets.nearLimitTag")
                          : t("budgets.onTrackTag")}
                    </span>

                    <button
                      type="button"
                      onClick={() => handleOpenEdit(budget)}
                      title={t("budgets.editBudgetAria", {
                        name: budgetDisplayName,
                      })}
                      aria-label={t("budgets.editBudgetAria", {
                        name: budgetDisplayName,
                      })}
                      className="tek-edit-button"
                    >
                      <Pencil size={15} />
                    </button>

                    <button
                      type="button"
                      onClick={() => setPendingDelete(budget)}
                      title={t("budgets.deleteBudgetAria", {
                        name: budgetDisplayName,
                      })}
                      aria-label={t("budgets.deleteBudgetAria", {
                        name: budgetDisplayName,
                      })}
                      className="tek-delete-button"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <div className="tek-budget-card-title">
                  <div>
                    <h3>{budgetDisplayName}</h3>
                    <span>{translateCategory(budget.category, t)}</span>
                  </div>
                </div>

                <div className="tek-budget-card-amounts">
                  <strong className="ll-tabular">
                    {formatCurrency(budget.spent)}
                  </strong>
                  <span className="ll-tabular">
                    {t("budgets.ofAmount", {
                      amount: formatCurrency(budget.limit),
                    })}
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
                    {t("budgets.percentUsed", { percent: percentage.toFixed(0) })}
                  </span>
                  <span className="ll-tabular">
                    {isOver
                      ? t("budgets.amountOver", {
                          amount: formatCurrency(budget.spent - budget.limit),
                        })
                      : t("budgets.amountLeft", {
                          amount: formatCurrency(budget.limit - budget.spent),
                        })}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        {budgetData.length === 0 && (
          <div className="tek-budget-empty">
            <Wallet size={34} />
            <h3>{t("budgets.emptyConfiguredTitle")}</h3>
            <p>
              {t("budgets.emptyConfiguredSubtitle", {
                mode: localizedModeLabel,
              })}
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
                <span className="tek-section-eyebrow">
                  {t("budgets.newLimitEyebrow")}
                </span>
                <h2>{t("budgets.createBudget")}</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowModal(false)}
                aria-label={t("a11y.close")}
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddBudget}>
              <label>{t("budgets.budgetName")}</label>
              <input
                type="text"
                placeholder={t("budgets.namePlaceholderFull")}
                value={newBudget.name}
                onChange={(e) =>
                  setNewBudget({ ...newBudget, name: e.target.value })
                }
                disabled={submitting}
                required
              />
              <label>
                {t("budgets.trackSpendingForMode", {
                  mode: localizedModeLabel,
                })}
              </label>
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
                    {cat === "Overall"
                      ? t("budgets.allExpensesOverall")
                      : translateCategory(cat, t)}
                  </option>
                ))}
              </select>
              <label>
                {t("budgets.limitWithCurrency", {
                  currency: currency || "INR",
                })}
              </label>
              <input
                type="number"
                min="0.01"
                step="any"
                placeholder={t("budgets.enterBudgetAmount")}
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
                <Plus size={17} />{" "}
                {submitting ? t("budgets.creating") : t("budgets.createBudget")}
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
                <span className="tek-section-eyebrow">
                  {t("budgets.editLimitEyebrow")}
                </span>
                <h2>{t("budgets.editBudget")}</h2>
              </div>

              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowEditModal(false)}
                aria-label={t("a11y.close")}
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateBudget}>
              <label>{t("budgets.budgetName")}</label>
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                disabled={submitting}
                required
              />
              <label>{t("budgets.trackSpendingFor")}</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                disabled={submitting}
              >
                {budgetCategoryOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "Overall"
                      ? t("budgets.allExpensesOverall")
                      : translateCategory(cat, t)}
                  </option>
                ))}
              </select>
              <label>
                {t("budgets.newLimitWithCurrency", {
                  currency: currency || "INR",
                })}
              </label>
              <input
                type="number"
                min="0.01"
                step="any"
                placeholder={t("budgets.enterNewBudgetLimit")}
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
                <Pencil size={17} />{" "}
                {submitting ? t("common.saving") : t("transactions.saveChanges")}
              </button>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={t("budgets.confirmDeleteTitle")}
        message={t("budgets.confirmDeleteMessage", {
          name: pendingDelete?.name || t("budgets.selectedFallback"),
        })}
        confirmLabel={t("budgets.deleteBudget")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Budgets;
