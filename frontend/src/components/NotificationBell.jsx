import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import { getBudgetSpentForCurrentMonth } from "../utils/budgetCategories";

function NotificationBell({ buttonClassName = "bento-circle-btn" }) {
  const navigate = useNavigate();
  const {
    budgets = [],
    goals = [],
    transactions = [],
    formatCurrency,
    preferences,
  } = useFinance();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  const masterEnabled = preferences?.notifications !== false;
  const budgetAlertsEnabled = masterEnabled && preferences?.budgetAlerts !== false;
  const goalAlertsEnabled = masterEnabled && preferences?.goalAlerts !== false;
  const anyEnabled = budgetAlertsEnabled || goalAlertsEnabled;

  const activeAlerts = useMemo(() => {
    const items = [];

    if (budgetAlertsEnabled) {
      (Array.isArray(budgets) ? budgets : []).forEach((budget) => {
        const spent = getBudgetSpentForCurrentMonth(budget, transactions);
        const limit = Number(budget.limit) || 0;
        const percentage = limit > 0 ? (spent / limit) * 100 : 0;

        if (percentage >= 80) {
          items.push({
            id: `budget-${budget.id}`,
            severity: percentage >= 100 ? "danger" : "warning",
            heading:
              percentage > 100
                ? t("notifications.overBudget")
                : percentage >= 100
                  ? t("notifications.limitReached")
                  : t("notifications.approachingLimit"),
            title: budget.name,
            detail: t("notifications.budgetDetail", {
              spent: formatCurrency(spent),
              limit: formatCurrency(limit),
              percent: Math.round(percentage),
            }),
            route: "/budgets",
          });
        }
      });
    }

    if (goalAlertsEnabled) {
      const now = new Date();
      now.setHours(0, 0, 0, 0);

      (Array.isArray(goals) ? goals : []).forEach((goal) => {
        const target = Number(goal.target) || 0;
        const saved = Number(goal.saved) || 0;
        if (target <= 0 || saved >= target || !goal.deadline) return;

        const deadlineDate = new Date(`${goal.deadline}T00:00:00`);
        if (Number.isNaN(deadlineDate.getTime())) return;

        const daysRemaining = Math.ceil(
          (deadlineDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
        );
        const remainingAmount = Math.max(0, target - saved);

        if (daysRemaining < 0) {
          items.push({
            id: `goal-${goal.id}`,
            severity: "danger",
            heading: t("notifications.goalPastDeadline"),
            title: goal.name,
            detail: t("notifications.goalOverdueDetail", {
              remaining: formatCurrency(remainingAmount),
              days: Math.abs(daysRemaining),
            }),
            route: "/goals",
          });
        } else if (daysRemaining <= 30) {
          items.push({
            id: `goal-${goal.id}`,
            severity: "warning",
            heading: t("notifications.goalDeadlineSoon"),
            title: goal.name,
            detail:
              daysRemaining === 0
                ? t("notifications.goalDueTodayDetail", {
                    remaining: formatCurrency(remainingAmount),
                  })
                : t("notifications.goalRemainingDetail", {
                    remaining: formatCurrency(remainingAmount),
                    days: daysRemaining,
                  }),
            route: "/goals",
          });
        }
      });
    }

    return items;
  }, [
    budgets,
    goals,
    transactions,
    budgetAlertsEnabled,
    goalAlertsEnabled,
    formatCurrency,
    t,
  ]);

  useEffect(() => {
    if (!open) return;

    const handleOutsideClick = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, [open]);

  return (
    <div ref={containerRef} className="bento-bell-wrap">
      <button
        type="button"
        className={buttonClassName}
        aria-label={t("a11y.notifications")}
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={18} aria-hidden="true" />
        {activeAlerts.length > 0 && <span className="bento-bell-dot" />}
      </button>

      {open && (
        <div className="tek-notification-popover bento-popover">
          <div className="tek-notification-header">
            <strong>{t("notifications.title")}</strong>
            <span>
              {activeAlerts.length === 1
                ? t("notifications.alertSingular")
                : t("notifications.alertPlural", { count: activeAlerts.length })}
            </span>
          </div>

          {!anyEnabled ? (
            <div className="tek-notification-empty">
              <p>{t("notifications.alertsOff")}</p>
              <button
                type="button"
                className="tek-notification-link"
                onClick={() => {
                  setOpen(false);
                  navigate("/settings");
                }}
              >
                {t("notifications.managePreferences")}
              </button>
            </div>
          ) : activeAlerts.length === 0 ? (
            <p className="tek-notification-empty-text">
              {t("notifications.allOnTrack")}
            </p>
          ) : (
            <div className="tek-notification-list">
              {activeAlerts.map((alert) => (
                <button
                  key={alert.id}
                  type="button"
                  className={`tek-notification-item ${alert.severity}`}
                  onClick={() => {
                    setOpen(false);
                    navigate(alert.route);
                  }}
                >
                  <strong>{alert.heading}</strong>
                  <span>{alert.title}</span>
                  <small>{alert.detail}</small>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
