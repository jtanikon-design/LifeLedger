import { useMemo, useState } from "react";
import {
  Target,
  Plus,
  Trash2,
  Pencil,
  X,
  CalendarDays,
  ShieldCheck,
  TrendingUp,
  Flag,
  Clock,
  AlertTriangle,
} from "lucide-react";

import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import {
  formatLocalizedDate,
  translateCategory,
  translateLifestyleField,
} from "../utils/localeFormat";
import AppShell from "../components/AppShell";
import ConfirmModal from "../components/ConfirmModal";

function getGoalPaceInfo(deadline, remaining, completed, formatCurrency, t) {
  if (completed) {
    return { tone: "good", text: t("goals.pace.reached") };
  }
  if (!deadline) {
    return { tone: "neutral", text: t("goals.pace.setTargetDate") };
  }

  const parsed = new Date(`${deadline}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((parsed - today) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      tone: "danger",
      text:
        overdueDays === 1
          ? t("goals.pace.overdueSingular", { amount: formatCurrency(remaining) })
          : t("goals.pace.overduePlural", {
              days: overdueDays,
              amount: formatCurrency(remaining),
            }),
    };
  }

  if (diffDays === 0) {
    return {
      tone: "warning",
      text: t("goals.pace.dueToday", { amount: formatCurrency(remaining) }),
    };
  }

  if (diffDays <= 30) {
    return {
      tone: "warning",
      text:
        diffDays === 1
          ? t("goals.pace.dueSoonSingular", { amount: formatCurrency(remaining) })
          : t("goals.pace.dueSoonPlural", {
              days: diffDays,
              amount: formatCurrency(remaining),
            }),
    };
  }

  const monthsLeft = Math.max(1, diffDays / 30.4375);
  const perMonth = remaining / monthsLeft;
  return {
    tone: "info",
    text: t("goals.pace.monthlyTarget", { amount: formatCurrency(perMonth) }),
  };
}

function Goals() {
  const {
    goals = [],
    addGoal,
    updateGoal,
    deleteGoal,
    addTransaction,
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

  const safeGoals = Array.isArray(goals) ? goals : [];
  const goalColors = lifestyleConfig.chartColors;
  const defaultGoalCategory = lifestyleConfig.goalCategories[0] || "Savings";

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const [showContributeModal, setShowContributeModal] = useState(false);
  const [contributingGoal, setContributingGoal] = useState(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [recordContributionTx, setRecordContributionTx] = useState(false);
  const [contributionError, setContributionError] = useState("");
  const [isSubmittingContribution, setIsSubmittingContribution] = useState(false);

  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    name: "",
    category: defaultGoalCategory,
    target: "",
    saved: "",
    deadline: "",
  });

  const goalCategoryOptions = useMemo(() => {
    const list = [...lifestyleConfig.goalCategories];
    if (form.category && !list.includes(form.category)) {
      list.unshift(form.category);
    }
    return list;
  }, [lifestyleConfig.goalCategories, form.category]);

  const totalTarget = safeGoals.reduce(
    (sum, goal) => sum + (Number(goal.target) || 0),
    0
  );

  const totalSaved = safeGoals.reduce(
    (sum, goal) => sum + (Number(goal.saved) || 0),
    0
  );

  const completedGoals = safeGoals.filter(
    (goal) =>
      Number(goal.target) > 0 && Number(goal.saved) >= Number(goal.target)
  ).length;

  const overallProgress = totalTarget
    ? Math.min((totalSaved / totalTarget) * 100, 100)
    : 0;

  const openAddModal = () => {
    setEditingId(null);
    setFormError("");
    setForm({
      name: "",
      category: defaultGoalCategory,
      target: "",
      saved: "0",
      deadline: "",
    });
    setShowModal(true);
  };

  const openContributeModal = (goal) => {
    setContributingGoal(goal);
    setContributionAmount("");
    setRecordContributionTx(false);
    setContributionError("");
    setIsSubmittingContribution(false);
    setShowContributeModal(true);
  };

  const handleContributeSubmit = async (e) => {
    e.preventDefault();
    if (!contributingGoal) return;

    setContributionError("");
    const amount = Number(contributionAmount);
    const target = Number(contributingGoal.target) || 0;
    const currentSaved = Number(contributingGoal.saved) || 0;
    const remaining = Math.max(target - currentSaved, 0);

    if (!Number.isFinite(amount) || amount <= 0) {
      setContributionError(t("goals.positiveContributionError"));
      return;
    }

    if (amount > remaining) {
      setContributionError(
        t("goals.exceedsRemainingError", { amount: formatCurrency(remaining) })
      );
      return;
    }

    const newSavedAmount = currentSaved + amount;

    try {
      setIsSubmittingContribution(true);
      const ok = await updateGoal(contributingGoal.id, {
        saved: newSavedAmount,
      });
      if (!ok) {
        setContributionError(t("goals.contributionFailed"));
        return;
      }
      if (recordContributionTx) {
        await addTransaction({
          title: t("goals.contributionTxTitle", { name: contributingGoal.name }),
          amount,
          type: "expense",
          category: "Savings",
          date: new Date().toISOString().slice(0, 10),
        });
      }
      setShowContributeModal(false);
      setContributingGoal(null);
      setContributionAmount("");
      setRecordContributionTx(false);
      setContributionError("");
    } catch (err) {
      setContributionError(err?.message || t("goals.contributionFailed"));
    } finally {
      setIsSubmittingContribution(false);
    }
  };

  const openEditModal = (goal) => {
    setEditingId(goal.id);
    setFormError("");
    setForm({
      name: goal.name || "",
      category: goal.category || defaultGoalCategory,
      target: String(goal.target ?? ""),
      saved: String(goal.saved ?? ""),
      deadline: goal.deadline || "",
    });
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");

    const target = Number(form.target);
    const saved = form.saved === "" ? 0 : Number(form.saved);

    if (
      !form.name.trim() ||
      !Number.isFinite(target) ||
      !Number.isFinite(saved) ||
      target <= 0 ||
      saved < 0 ||
      saved > target ||
      !form.deadline
    ) {
      setFormError(t("goals.validationError"));
      return;
    }

    const goalData = {
      name: form.name.trim(),
      category: form.category,
      target,
      saved,
      deadline: form.deadline,
    };

    setSubmitting(true);
    try {
      const ok =
        editingId !== null
          ? await updateGoal(editingId, goalData)
          : await addGoal({
              ...goalData,
              color: goalColors[safeGoals.length % goalColors.length],
            });

      if (ok) {
        setShowModal(false);
        setEditingId(null);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;

    setDeleting(true);
    try {
      await deleteGoal(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AppShell
      activePage="Goals"
      eyebrow={t("goals.savingsTargetsEyebrow", { mode: localizedModeLabel })}
      title={t("goals.financialGoalsTitle")}
      subtitle={t("goals.financialGoalsSubtitle")}
      pageClassName="tek-transactions tek-goals"
      headerAction={
        <button
          className="tek-goal-add-button"
          onClick={openAddModal}
          type="button"
        >
          <Plus size={17} /> {t("goals.newGoal")}
        </button>
      }
    >
      <section className="tek-goals-overview">
        <div className="tek-goal-overview-card">
          <span className="tek-goal-overview-icon">
            <Target size={19} />
          </span>
          <span className="tek-goal-overview-label">
            {t("goals.totalGoalTarget")}
          </span>
          <h3 className="ll-tabular">{formatCurrency(totalTarget)}</h3>
        </div>

        <div className="tek-goal-overview-card">
          <span className="tek-goal-overview-icon">
            <TrendingUp size={19} />
          </span>
          <span className="tek-goal-overview-label">
            {t("goals.totalSaved")}
          </span>
          <h3 className="ll-tabular">{formatCurrency(totalSaved)}</h3>
        </div>

        <div className="tek-goal-overview-card">
          <span className="tek-goal-overview-icon">
            <Flag size={19} />
          </span>
          <span className="tek-goal-overview-label">
            {t("goals.activeGoals")}
          </span>
          <h3 className="ll-tabular">{safeGoals.length}</h3>
        </div>

        <div className="tek-goal-overview-card">
          <span className="tek-goal-overview-icon">
            <ShieldCheck size={19} />
          </span>
          <span className="tek-goal-overview-label">
            {t("goals.completedGoals")}
          </span>
          <h3 className="ll-tabular">{completedGoals}</h3>
        </div>
      </section>

      <section className="tek-goals-progress-panel">
        <div className="tek-goals-progress-heading">
          <div>
            <span className="tek-section-eyebrow">
              {t("goals.overallProgress")}
            </span>
            <h2>{t("goals.combinedProgress")}</h2>
          </div>

          <strong className="ll-tabular">{overallProgress.toFixed(1)}%</strong>
        </div>

        <div className="tek-goals-progress-track">
          <div
            className="tek-goals-progress-fill"
            style={{ width: `${overallProgress}%` }}
          />
        </div>

        <div className="tek-goals-progress-foot">
          <span className="ll-tabular">
            {t("goals.savedAmountLabel", {
              amount: formatCurrency(totalSaved),
            })}
          </span>
          <span className="ll-tabular">
            {t("goals.remainingAmountLabel", {
              amount: formatCurrency(Math.max(totalTarget - totalSaved, 0)),
            })}
          </span>
        </div>
      </section>

      <section className="tek-goals-section-heading">
        <div>
          <span className="tek-section-eyebrow">
            {t("goals.milestonesEyebrow")}
          </span>
          <h2>{t("goals.yourSavingsGoals")}</h2>
        </div>
      </section>

      {safeGoals.length === 0 ? (
        <div className="tek-goals-empty">
          <Target size={38} />
          <h3>{t("goals.noActiveGoals")}</h3>
          <p>{t("goals.emptyWithMode", { mode: localizedModeLabel })}</p>

          <button
            className="tek-goal-add-button"
            onClick={openAddModal}
            type="button"
          >
            <Plus size={17} /> {t("goals.createGoal")}
          </button>
        </div>
      ) : (
        <section className="tek-goals-grid">
          {safeGoals.map((goal, index) => {
            const target = Number(goal.target) || 0;
            const saved = Number(goal.saved) || 0;

            const progress = target
              ? Math.min((saved / target) * 100, 100)
              : 0;

            const remaining = Math.max(target - saved, 0);
            const completed = target > 0 && saved >= target;
            const color = goal.color || goalColors[index % goalColors.length];
            const paceInfo = getGoalPaceInfo(
              goal.deadline,
              remaining,
              completed,
              formatCurrency,
              t
            );
            const goalDisplayName = goal.name || t("goals.unnamedGoal");
            const formattedDeadline = goal.deadline
              ? formatLocalizedDate(goal.deadline, locale) || goal.deadline
              : t("goals.notSet");

            return (
              <article className="tek-goal-card" key={goal.id}>
                <div className="tek-goal-card-top">
                  <div
                    className="tek-goal-icon"
                    style={{
                      color,
                      borderColor: `${color}55`,
                    }}
                  >
                    <Target size={21} />
                  </div>

                  <div className="tek-goal-actions">
                    <button
                      aria-label={t("goals.editGoal")}
                      title={t("goals.editGoal")}
                      onClick={() => openEditModal(goal)}
                      type="button"
                    >
                      <Pencil size={15} />
                    </button>

                    <button
                      aria-label={t("goals.deleteGoal")}
                      title={t("goals.deleteGoal")}
                      onClick={() => setPendingDelete(goal)}
                      type="button"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>

                <span className="tek-goal-category">
                  {translateCategory(goal.category || "Savings", t)}
                </span>

                <h3>{goalDisplayName}</h3>

                <div className="tek-goal-amounts">
                  <div>
                    <span>{t("goals.amountSavedLabel")}</span>
                    <strong className="ll-tabular">
                      {formatCurrency(saved)}
                    </strong>
                  </div>

                  <div>
                    <span>{t("goals.targetAmountLabel")}</span>
                    <strong className="ll-tabular">
                      {formatCurrency(target)}
                    </strong>
                  </div>
                </div>

                <div className="tek-goal-progress-track">
                  <div
                    className="tek-goal-progress-fill"
                    style={{
                      width: `${progress}%`,
                      background: color,
                    }}
                  />
                </div>

                <div className="tek-goal-progress-label">
                  <strong className="ll-tabular">
                    {t("goals.percentComplete", {
                      percent: progress.toFixed(1),
                    })}
                  </strong>
                  <span className="ll-tabular">
                    {t("goals.amountLeft", {
                      amount: formatCurrency(remaining),
                    })}
                  </span>
                </div>

                {paceInfo && (
                  <div className={`ll-goal-pace-row ${paceInfo.tone}`}>
                    {paceInfo.tone === "danger" ? (
                      <AlertTriangle size={13} />
                    ) : (
                      <Clock size={13} />
                    )}
                    <span className="ll-tabular">{paceInfo.text}</span>
                  </div>
                )}

                <div className="tek-goal-deadline">
                  <CalendarDays size={14} />
                  <span>
                    {t("goals.deadlinePrefix", { date: formattedDeadline })}
                  </span>

                  {completed ? (
                    <strong>{t("goals.completedTag")}</strong>
                  ) : (
                    <button
                      type="button"
                      className="tek-goal-add-button"
                      style={{
                        padding: "6px 12px",
                        fontSize: "10px",
                        marginLeft: "auto",
                      }}
                      onClick={() => openContributeModal(goal)}
                    >
                      <Plus size={13} /> {t("goals.contribute")}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}

      {showModal && (
        <div
          className="tek-goal-modal-overlay"
          onClick={() => !submitting && setShowModal(false)}
        >
          <form
            className="tek-goal-modal"
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tek-goal-modal-heading">
              <div>
                <span className="tek-section-eyebrow">
                  {t("goals.detailsEyebrow")}
                </span>
                <h2>
                  {editingId !== null
                    ? t("goals.editFinancialGoal")
                    : t("goals.createNewGoal")}
                </h2>
              </div>

              <button
                type="button"
                className="tek-goal-close"
                onClick={() => !submitting && setShowModal(false)}
                aria-label={t("a11y.close")}
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            {formError && <p className="tek-form-error">{formError}</p>}

            <label>{t("goals.goalName")}</label>
            <input
              type="text"
              placeholder={t("goals.namePlaceholderFull")}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              disabled={submitting}
              required
            />

            <label>
              {t("goals.categoryWithMode", { mode: localizedModeLabel })}
            </label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              disabled={submitting}
            >
              {goalCategoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {translateCategory(cat, t)}
                </option>
              ))}
            </select>

            <div className="tek-goal-form-row">
              <div>
                <label>
                  {t("goals.targetWithCurrency", {
                    currency: currency || "INR",
                  })}
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  placeholder="100000"
                  value={form.target}
                  onChange={(e) => setForm({ ...form, target: e.target.value })}
                  disabled={submitting}
                  required
                />
              </div>

              <div>
                <label>
                  {t("goals.savedWithCurrency", {
                    currency: currency || "INR",
                  })}
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  placeholder="25000"
                  value={form.saved}
                  onChange={(e) => setForm({ ...form, saved: e.target.value })}
                  disabled={submitting}
                  required
                />
              </div>
            </div>

            <label>{t("goals.deadline")}</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) => setForm({ ...form, deadline: e.target.value })}
              disabled={submitting}
              required
            />

            <button
              type="submit"
              className="tek-goal-submit"
              disabled={submitting}
            >
              <Plus size={17} />
              {submitting
                ? t("common.saving")
                : editingId !== null
                  ? t("transactions.saveChanges")
                  : t("goals.createGoal")}
            </button>
          </form>
        </div>
      )}

      {showContributeModal && contributingGoal && (
        <div
          className="tek-goal-modal-overlay"
          onClick={() =>
            !isSubmittingContribution && setShowContributeModal(false)
          }
        >
          <form
            className="tek-goal-modal"
            onSubmit={handleContributeSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tek-goal-modal-heading">
              <div>
                <span className="tek-section-eyebrow">
                  {t("goals.quickContributionEyebrow")}
                </span>
                <h2>{t("goals.contributeToGoal")}</h2>
              </div>

              <button
                type="button"
                className="tek-goal-close"
                onClick={() =>
                  !isSubmittingContribution && setShowContributeModal(false)
                }
                aria-label={t("a11y.close")}
                disabled={isSubmittingContribution}
              >
                <X size={20} />
              </button>
            </div>

            <div className="ll-contribute-summary">
              <div>
                <strong>{t("goals.goalLabel")}:</strong> {contributingGoal.name}
              </div>
              <div>
                <strong>{t("goals.currentSavedLabel")}:</strong>{" "}
                {formatCurrency(Number(contributingGoal.saved) || 0)}
              </div>
              <div>
                <strong>{t("goals.target")}:</strong>{" "}
                {formatCurrency(Number(contributingGoal.target) || 0)}
              </div>
              <div>
                <strong>{t("goals.remainingLabel")}:</strong>{" "}
                {formatCurrency(
                  Math.max(
                    (Number(contributingGoal.target) || 0) -
                      (Number(contributingGoal.saved) || 0),
                    0
                  )
                )}
              </div>
            </div>

            {contributionError && (
              <p className="tek-form-error">{contributionError}</p>
            )}

            <label>
              {t("goals.contributionWithCurrency", {
                currency: currency || "INR",
              })}
            </label>
            <input
              type="number"
              step="any"
              min="0.01"
              placeholder={t("goals.contributionPlaceholder")}
              value={contributionAmount}
              onChange={(e) => setContributionAmount(e.target.value)}
              disabled={isSubmittingContribution}
              required
            />

            <label className="bento-checkbox-row">
              <input
                type="checkbox"
                checked={recordContributionTx}
                onChange={(e) => setRecordContributionTx(e.target.checked)}
                disabled={isSubmittingContribution}
              />
              <span>{t("goals.recordAsExpense")}</span>
            </label>

            <button
              type="submit"
              className="tek-goal-submit"
              disabled={isSubmittingContribution}
              style={{ marginTop: "16px" }}
            >
              <Plus size={17} />
              {isSubmittingContribution
                ? t("common.processing")
                : t("goals.confirmContribution")}
            </button>
          </form>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={t("goals.confirmDeleteTitle")}
        message={t("goals.deleteGoalMessage", {
          name: pendingDelete?.name || t("goals.selectedFallback"),
        })}
        confirmLabel={t("goals.deleteGoal")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Goals;
