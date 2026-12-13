import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Bell } from "lucide-react";
import { useFinance } from "../context/FinanceContext";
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
                ? "Over budget"
                : percentage >= 100
                  ? "Limit reached"
                  : "Approaching limit",
            title: budget.name,
            detail: `${formatCurrency(spent)} of ${formatCurrency(limit)} (${Math.round(percentage)}%)`,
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
            heading: "Goal past deadline",
            title: goal.name,
            detail: `${formatCurrency(remainingAmount)} left · overdue by ${Math.abs(daysRemaining)}d`,
            route: "/goals",
          });
        } else if (daysRemaining <= 30) {
          items.push({
            id: `goal-${goal.id}`,
            severity: "warning",
            heading: "Goal deadline soon",
            title: goal.name,
            detail: `${formatCurrency(remainingAmount)} left · ${daysRemaining === 0 ? "due today" : `${daysRemaining}d remaining`}`,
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
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
      >
        <Bell size={18} />
        {activeAlerts.length > 0 && <span className="bento-bell-dot" />}
      </button>

      {open && (
        <div className="tek-notification-popover bento-popover">
          <div className="tek-notification-header">
            <strong>Notifications</strong>
            <span>
              {activeAlerts.length} {activeAlerts.length === 1 ? "alert" : "alerts"}
            </span>
          </div>

          {!anyEnabled ? (
            <div className="tek-notification-empty">
              <p>Alerts are turned off in Settings.</p>
              <button
                type="button"
                className="tek-notification-link"
                onClick={() => {
                  setOpen(false);
                  navigate("/settings");
                }}
              >
                Manage preferences →
              </button>
            </div>
          ) : activeAlerts.length === 0 ? (
            <p className="tek-notification-empty-text">
              Everything is on track. No budget or goal alerts right now.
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
