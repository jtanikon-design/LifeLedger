
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Receipt,
  Wallet,
  Target,
  BarChart3,
  Settings,
  Bell,
  Zap,
  Plus,
  Trash2,
  Pencil,
  X,
  CalendarDays,
  ShieldCheck,
  TrendingUp,
  Flag,
} from "lucide-react";

import { useFinance } from "../context/FinanceContext";

const goalColors = ["#56e6df", "#8b83ff", "#ffb86c", "#65db9b"];

function Goals() {
  const navigate = useNavigate();

  const {
    goals = [],
    addGoal,
    updateGoal,
    deleteGoal,
    formatCurrency,
    currency,
  } = useFinance();

  const safeGoals = Array.isArray(goals) ? goals : [];

  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);

  const [showContributeModal, setShowContributeModal] = useState(false);
  const [contributingGoal, setContributingGoal] = useState(null);
  const [contributionAmount, setContributionAmount] = useState("");
  const [contributionError, setContributionError] = useState("");
  const [isSubmittingContribution, setIsSubmittingContribution] = useState(false);

  const [form, setForm] = useState({
    name: "",
    category: "Savings",
    target: "",
    saved: "",
    deadline: "",
  });

  const totalTarget = safeGoals.reduce(
    (sum, goal) => sum + (Number(goal.target) || 0),
    0
  );

  const totalSaved = safeGoals.reduce(
    (sum, goal) => sum + (Number(goal.saved) || 0),
    0
  );

  const completedGoals = safeGoals.filter(
    (goal) => Number(goal.saved) >= Number(goal.target)
  ).length;

  const overallProgress = totalTarget
    ? Math.min((totalSaved / totalTarget) * 100, 100)
    : 0;

  const openAddModal = () => {
    setEditingId(null);

    setForm({
      name: "",
      category: "Savings",
      target: "",
      saved: "",
      deadline: "",
    });

    setShowModal(true);
  };
  const openContributeModal = (goal) => {
    setContributingGoal(goal);
    setContributionAmount("");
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
      setContributionError("Please enter a valid positive contribution amount.");
      return;
    }

    if (amount > remaining) {
      setContributionError(`Contribution cannot exceed the remaining amount (${formatCurrency(remaining)}).`);
      return;
    }

    const newSavedAmount = currentSaved + amount;

    try {
      setIsSubmittingContribution(true);
      await updateGoal(contributingGoal.id, { saved: newSavedAmount });
      setShowContributeModal(false);
      setContributingGoal(null);
      setContributionAmount("");
      setContributionError("");
    } catch (err) {
      setContributionError(err?.message || "Failed to update goal contribution. Please try again.");
    } finally {
      setIsSubmittingContribution(false);
    }
  };

  const openEditModal = (goal) => {
    setEditingId(goal.id);

    setForm({
      name: goal.name || "",
      category: goal.category || "Savings",
      target: String(goal.target ?? ""),
      saved: String(goal.saved ?? ""),
      deadline: goal.deadline || "",
    });

    setShowModal(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();

    const target = Number(form.target);
    const saved = Number(form.saved);

    if (
      !form.name.trim() ||
      !Number.isFinite(target) ||
      !Number.isFinite(saved) ||
      target <= 0 ||
      saved < 0 ||
      saved > target ||
      !form.deadline
    ) {
      alert(
        "Please enter valid goal details. Savings cannot exceed the target."
      );
      return;
    }

    const goalData = {
      name: form.name.trim(),
      category: form.category,
      target,
      saved,
      deadline: form.deadline,
    };

    if (editingId !== null) {
      updateGoal(editingId, goalData);
    } else {
      addGoal({
        ...goalData,
        color: goalColors[safeGoals.length % goalColors.length],
      });
    }

    setShowModal(false);
    setEditingId(null);
  };

  const handleDeleteGoal = (id) => {
    if (window.confirm("Delete this financial goal?")) {
      deleteGoal(id);
    }
  };

  return (
    <div className="tek-dashboard tek-transactions tek-goals">
      <aside className="tek-sidebar">
        <div className="tek-brand">
          <div className="tek-brand-icon">
            <Zap size={24} />
          </div>
          <div>
            <h2>LIFELEDGER</h2>
            <span>TEK FINANCIAL SYSTEM</span>
          </div>
        </div>

        <div className="tek-sidebar-label">COMMAND MENU</div>

        <nav className="tek-nav">
          <button className="tek-nav-item" onClick={() => navigate("/")}>
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/transactions")}
          >
            <Receipt size={18} />
            <span>Transactions</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/budgets")}
          >
            <Wallet size={18} />
            <span>Budgets</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/analytics")}
          >
            <BarChart3 size={18} />
            <span>Analytics</span>
          </button>

          <button className="tek-nav-item active">
            <Target size={18} />
            <span>Goals</span>
          </button>
        </nav>

        <div className="tek-sidebar-bottom">
          <button
            className="tek-nav-item"
            onClick={() => navigate("/settings")}
          >
            <Settings size={18} />
            <span>Settings</span>
          </button>

          <div className="tek-system-status">
            <span className="tek-status-dot" />
            SYSTEM ONLINE
          </div>

          <span className="tek-sidebar-version">
            FINANCIAL DATABASE v1.0
          </span>
        </div>
      </aside>

      <main className="tek-main">
        <header className="tek-header">
          <div>
            <div className="tek-header-eyebrow">
              <Flag size={13} /> FINANCIAL GOAL MANAGEMENT
            </div>
            <h1>Goals Command Center</h1>
          </div>

          <div className="tek-header-right">
            <span className="tek-live-indicator">LIVE DATABASE</span>

            <button
              className="tek-icon-button"
              aria-label="Notifications"
              type="button"
            >
              <Bell size={19} />
            </button>

            <div className="tek-user-avatar">S</div>
          </div>
        </header>

        <section className="tek-transaction-intro">
          <div>
            <div className="tek-intro-tag">
              <ShieldCheck size={14} /> RESOURCE PLANNING SYSTEM
            </div>

            <h2>
              Mission <span>Objectives.</span>
            </h2>

            <p>
              Define your financial missions. Track your progress.
              Turn every target into an achievement.
            </p>
          </div>

          <div className="tek-intro-icon">
            <Target size={42} />
          </div>
        </section>

        <section className="tek-goals-overview">
          <div className="tek-goal-overview-card">
            <span className="tek-goal-overview-icon">
              <Target size={19} />
            </span>
            <span className="tek-goal-overview-label">
              TOTAL GOAL TARGET
            </span>
            <h3>{formatCurrency(totalTarget)}</h3>
          </div>

          <div className="tek-goal-overview-card">
            <span className="tek-goal-overview-icon">
              <TrendingUp size={19} />
            </span>
            <span className="tek-goal-overview-label">
              TOTAL SAVED
            </span>
            <h3>{formatCurrency(totalSaved)}</h3>
          </div>

          <div className="tek-goal-overview-card">
            <span className="tek-goal-overview-icon">
              <Flag size={19} />
            </span>
            <span className="tek-goal-overview-label">
              ACTIVE MISSIONS
            </span>
            <h3>{safeGoals.length}</h3>
          </div>

          <div className="tek-goal-overview-card">
            <span className="tek-goal-overview-icon">
              <ShieldCheck size={19} />
            </span>
            <span className="tek-goal-overview-label">
              COMPLETED MISSIONS
            </span>
            <h3>{completedGoals}</h3>
          </div>
        </section>

        <section className="tek-goals-progress-panel">
          <div className="tek-goals-progress-heading">
            <div>
              <span className="tek-section-eyebrow">
                GLOBAL MISSION STATUS
              </span>
              <h2>Overall savings progress</h2>
            </div>

            <strong>{overallProgress.toFixed(1)}%</strong>
          </div>

          <div className="tek-goals-progress-track">
            <div
              className="tek-goals-progress-fill"
              style={{ width: `${overallProgress}%` }}
            />
          </div>

          <div className="tek-goals-progress-foot">
            <span>{formatCurrency(totalSaved)} secured</span>
            <span>
              {formatCurrency(Math.max(totalTarget - totalSaved, 0))} remaining
            </span>
          </div>
        </section>

        <section className="tek-goals-section-heading">
          <div>
            <span className="tek-section-eyebrow">
              MISSION INVENTORY / 001
            </span>
            <h2>Your financial objectives</h2>
          </div>

          <button
            className="tek-goal-add-button"
            onClick={openAddModal}
            type="button"
          >
            <Plus size={17} /> New Goal
          </button>
        </section>

        {safeGoals.length === 0 ? (
          <div className="tek-goals-empty">
            <Target size={38} />
            <h3>No active missions</h3>
            <p>
              Create your first financial goal and start tracking progress.
            </p>

            <button
              className="tek-goal-add-button"
              onClick={openAddModal}
              type="button"
            >
              <Plus size={17} /> Create Goal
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
              const completed = saved >= target;
              const color =
                goal.color || goalColors[index % goalColors.length];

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
                        aria-label="Edit goal"
                        onClick={() => openEditModal(goal)}
                        type="button"
                      >
                        <Pencil size={15} />
                      </button>

                      <button
                        aria-label="Delete goal"
                        onClick={() => handleDeleteGoal(goal.id)}
                        type="button"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  <span className="tek-goal-category">
                    {goal.category || "Savings"}
                  </span>

                  <h3>{goal.name || "Unnamed Goal"}</h3>

                  <div className="tek-goal-amounts">
                    <div>
                      <span>AMOUNT SAVED</span>
                      <strong>{formatCurrency(saved)}</strong>
                    </div>

                    <div>
                      <span>TARGET AMOUNT</span>
                      <strong>{formatCurrency(target)}</strong>
                    </div>
                  </div>

                  <div className="tek-goal-progress-track">
                    <div
                      className="tek-goal-progress-fill"
                      style={{
                        width: `${progress}%`,
                        background: color,
                        boxShadow: `0 0 12px ${color}66`,
                      }}
                    />
                  </div>

                  <div className="tek-goal-progress-label">
                    <strong>{progress.toFixed(1)}% COMPLETE</strong>
                    <span>{formatCurrency(remaining)} LEFT</span>
                  </div>

                  <div className="tek-goal-deadline">
                    <CalendarDays size={14} />
                    <span>
                      DEADLINE: {goal.deadline || "Not set"}
                    </span>

                    {completed ? (
                      <strong>MISSION COMPLETE</strong>
                    ) : (
                      <button
                        type="button"
                        className="tek-goal-add-button"
                        style={{ padding: "6px 12px", fontSize: "10px", marginLeft: "auto" }}
                        onClick={() => openContributeModal(goal)}
                      >
                        <Plus size={13} /> Contribute
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </section>
        )}

        <footer className="tek-footer">
          <span>LIFELEDGER FINANCIAL SYSTEM</span>
          <span>TEK DATABASE • GOALS ONLINE</span>
        </footer>
      </main>

      {showModal && (
        <div
          className="tek-goal-modal-overlay"
          onClick={() => setShowModal(false)}
        >
          <form
            className="tek-goal-modal"
            onSubmit={handleSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tek-goal-modal-heading">
              <div>
                <span className="tek-section-eyebrow">
                  MISSION CONFIGURATION
                </span>
                <h2>
                  {editingId !== null
                    ? "Edit Financial Goal"
                    : "Create New Goal"}
                </h2>
              </div>

              <button
                type="button"
                className="tek-goal-close"
                onClick={() => setShowModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <label>GOAL NAME</label>
            <input
              type="text"
              placeholder="e.g. Buy a new laptop"
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
              required
            />

            <label>CATEGORY</label>
            <select
              value={form.category}
              onChange={(e) =>
                setForm({ ...form, category: e.target.value })
              }
            >
              <option>Savings</option>
              <option>Security</option>
              <option>Technology</option>
              <option>Travel</option>
              <option>Investment</option>
              <option>Education</option>
              <option>Other</option>
            </select>

            <div className="tek-goal-form-row">
              <div>
                <label>TARGET AMOUNT ({currency || "INR"})</label>
                <input
                  type="number"
                  min="1"
                  placeholder="100000"
                  value={form.target}
                  onChange={(e) =>
                    setForm({ ...form, target: e.target.value })
                  }
                  required
                />
              </div>

              <div>
                <label>AMOUNT SAVED ({currency || "INR"})</label>
                <input
                  type="number"
                  min="0"
                  placeholder="25000"
                  value={form.saved}
                  onChange={(e) =>
                    setForm({ ...form, saved: e.target.value })
                  }
                  required
                />
              </div>
            </div>

            <label>DEADLINE</label>
            <input
              type="date"
              value={form.deadline}
              onChange={(e) =>
                setForm({ ...form, deadline: e.target.value })
              }
              required
            />

            <button type="submit" className="tek-goal-submit">
              <Plus size={17} />
              {editingId !== null
                ? "Save Changes"
                : "Initialize Mission"}
            </button>
          </form>
        </div>
      )}
      {showContributeModal && contributingGoal && (
        <div
          className="tek-goal-modal-overlay"
          onClick={() => !isSubmittingContribution && setShowContributeModal(false)}
        >
          <form
            className="tek-goal-modal"
            onSubmit={handleContributeSubmit}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="tek-goal-modal-heading">
              <div>
                <span className="tek-section-eyebrow">
                  QUICK CONTRIBUTION
                </span>
                <h2>Contribute to Goal</h2>
              </div>

              <button
                type="button"
                className="tek-goal-close"
                onClick={() => !isSubmittingContribution && setShowContributeModal(false)}
                aria-label="Close"
                disabled={isSubmittingContribution}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ marginBottom: "16px", color: "#91abad", fontSize: "12px", display: "flex", flexDirection: "column", gap: "6px" }}>
              <div><strong style={{ color: "#e9ffff" }}>Goal:</strong> {contributingGoal.name}</div>
              <div><strong style={{ color: "#e9ffff" }}>Current Saved:</strong> {formatCurrency(Number(contributingGoal.saved) || 0)}</div>
              <div><strong style={{ color: "#e9ffff" }}>Target:</strong> {formatCurrency(Number(contributingGoal.target) || 0)}</div>
              <div><strong style={{ color: "#e9ffff" }}>Remaining:</strong> {formatCurrency(Math.max((Number(contributingGoal.target) || 0) - (Number(contributingGoal.saved) || 0), 0))}</div>
            </div>

            {contributionError && (
              <div style={{ marginBottom: "16px", padding: "10px 12px", background: "rgba(255, 100, 100, 0.15)", border: "1px solid rgba(255, 100, 100, 0.4)", borderRadius: "8px", color: "#ff8b8b", fontSize: "11px" }}>
                {contributionError}
              </div>
            )}

            <label>CONTRIBUTION AMOUNT ({currency || "INR"})</label>
            <input
              type="number"
              step="any"
              min="0.01"
              placeholder="Enter amount to contribute"
              value={contributionAmount}
              onChange={(e) => setContributionAmount(e.target.value)}
              disabled={isSubmittingContribution}
              required
            />

            <button type="submit" className="tek-goal-submit" disabled={isSubmittingContribution} style={{ marginTop: "16px" }}>
              <Plus size={17} />
              {isSubmittingContribution ? "Processing..." : "Confirm Contribution"}
            </button>
          </form>
        </div>
      )}

    </div>
  );
}

export default Goals;
