
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Receipt, Wallet, Target, BarChart3, Settings,
  Bell, Plus, ArrowUpRight, ArrowDownRight, Utensils, Car,
  ShoppingBag, Home, HeartPulse, Gamepad2, Zap, ShieldCheck,
  X, Activity, Database, Pencil,
} from "lucide-react";

import { useFinance } from "../context/FinanceContext";

const budgetIcons = {
  "food & dining": Utensils,
  transportation: Car,
  shopping: ShoppingBag,
  "home & utilities": Home,
  "health & fitness": HeartPulse,
  entertainment: Gamepad2,
};

const budgetColors = {
  "food & dining": "cyan",
  transportation: "blue",
  shopping: "purple",
  "home & utilities": "green",
  "health & fitness": "pink",
  entertainment: "orange",
};

const categoryAliases = {
  "food & dining": ["food", "dining", "groceries", "restaurant"],
  transportation: ["transport", "transportation", "travel", "fuel", "commute"],
  shopping: ["shopping", "online shopping"],
  "home & utilities": ["bills", "utilities", "electricity", "internet", "rent", "home"],
  "health & fitness": ["health", "fitness", "medical", "wellness"],
  entertainment: ["entertainment", "movies", "movie", "games"],
};


function getBudgetSpent(budget, transactions) {
  const budgetCategory = String(
    budget?.category || "Overall"
  ).toLowerCase().trim();

  const now = new Date();

  const aliases = {
    "food & dining": ["food", "dining", "groceries", "restaurant"],
    transportation: ["transport", "travel", "fuel", "commute"],
    shopping: ["online shopping"],
    "home & utilities": ["bills", "utilities", "electricity", "internet", "rent", "home"],
    "health & fitness": ["health", "fitness", "medical", "wellness"],
    entertainment: ["movies", "movie", "games"],
  };

  return transactions
    .filter((transaction) => {
      const date = new Date(`${transaction.date}T00:00:00`);

      const isCurrentMonth =
        !Number.isNaN(date.getTime()) &&
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth();

      const transactionCategory = String(
        transaction.category || ""
      ).toLowerCase().trim();

      const isOverall =
        budgetCategory === "overall" ||
        budgetCategory === "custom";

      const matchesCategory =
        budgetCategory === transactionCategory ||
        (aliases[budgetCategory] || []).includes(transactionCategory);

      return (
        String(transaction.type || "").toLowerCase() === "expense" &&
        isCurrentMonth &&
        (isOverall || matchesCategory)
      );
    })
    .reduce(
      (total, transaction) =>
        total + Number(transaction.amount || 0),
      0
    );
}


function Budgets() {
  const navigate = useNavigate();

  const {
    budgets = [],
    transactions = [],
    addBudget,
    updateBudget,
    formatCurrency,
    currency,
  } = useFinance();

  const [showModal, setShowModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);

  const [newBudget, setNewBudget] = useState({
  name: "",
  limit: "",
  category: "Overall",
});

  const [editingBudget, setEditingBudget] = useState(null);
  const [editLimit, setEditLimit] = useState("");
  const [editCategory, setEditCategory] = useState("Overall");
  const budgetData = useMemo(
    () =>
      budgets.map((budget) => ({
        ...budget,
        spent: getBudgetSpent(budget, transactions),
      })),
    [budgets, transactions]
  );

  const totalBudget = budgetData.reduce(
    (sum, item) => sum + Number(item.limit || 0), 0
  );

  const totalSpent = budgetData.reduce(
    (sum, item) => sum + item.spent, 0
  );

  const remaining = totalBudget - totalSpent;
  const usage = totalBudget ? (totalSpent / totalBudget) * 100 : 0;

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
  };

  // Open the edit window for a selected budget
  const handleOpenEdit = (budget) => {
    setEditingBudget(budget);
    setEditLimit(String(budget.limit));
    setEditCategory(
  budget.category === "Custom" || !budget.category
    ? "Overall"
    : budget.category
);
    setShowEditModal(true);
  };

  // Save the updated budget limit to SQLite
  const handleUpdateBudget = async (e) => {
    e.preventDefault();

    if (!editingBudget || Number(editLimit) <= 0) return;

    const success = await updateBudget(editingBudget.id, {
      limit: Number(editLimit),
      category: editCategory,
    });

    if (success) {
      setShowEditModal(false);
      setEditingBudget(null);
      setEditLimit("");
    }
  };

  return (
    <div className="tek-dashboard tek-transactions tek-budgets">
      <aside className="tek-sidebar">
        <div className="tek-brand">
          <div className="tek-brand-icon"><Zap size={24} /></div>
          <div>
            <h2>LIFELEDGER</h2>
            <span>TEK FINANCIAL SYSTEM</span>
          </div>
        </div>

        <div className="tek-sidebar-label">COMMAND MENU</div>

        <nav className="tek-nav">
          <button className="tek-nav-item" onClick={() => navigate("/")}>
            <LayoutDashboard size={18} /><span>Dashboard</span>
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/transactions")}>
            <Receipt size={18} /><span>Transactions</span>
          </button>
          <button className="tek-nav-item active">
            <Wallet size={18} /><span>Budgets</span>
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/analytics")}>
            <BarChart3 size={18} /><span>Analytics</span>
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/goals")}>
            <Target size={18} /><span>Goals</span>
          </button>
        </nav>

        <div className="tek-sidebar-bottom">
          <button className="tek-nav-item" onClick={() => navigate("/settings")}>
            <Settings size={18} /><span>Settings</span>
          </button>
          <div className="tek-system-status">
            <span className="tek-status-dot" /> SYSTEM ONLINE
          </div>
          <span className="tek-sidebar-version">FINANCIAL DATABASE v1.0</span>
        </div>
      </aside>

      <main className="tek-main">
        <header className="tek-header">
          <div>
            <div className="tek-header-eyebrow">
              <Activity size={13} /> FINANCIAL CONTROL SYSTEM
            </div>
            <h1>Budget Control</h1>
          </div>

          <div className="tek-header-right">
            <span className="tek-live-indicator">LIVE DATABASE</span>
            <button className="tek-icon-button" aria-label="Notifications">
              <Bell size={19} />
            </button>
            <div className="tek-user-avatar">S</div>
          </div>
        </header>

        <section className="tek-transaction-intro">
          <div>
            <div className="tek-intro-tag">
              <ShieldCheck size={14} /> RESOURCE MANAGEMENT
            </div>
            <h2>Budget <span>Intelligence.</span></h2>
            <p>
              Monitor your resource allocation. Control your spending.
              Protect your financial future.
            </p>
          </div>
          <div className="tek-intro-icon"><Database size={42} /></div>
        </section>

        <section className="tek-budget-overview">
          <div className="tek-budget-overview-main">
            <div className="tek-budget-overview-top">
              <div>
                <span className="tek-budget-label">TOTAL RESOURCE ALLOCATION</span>
                <h2>{formatCurrency(totalBudget)}</h2>
              </div>
              <div className="tek-budget-overview-icon"><Wallet size={23} /></div>
            </div>

            <div className="tek-budget-progress-track">
              <div
                className="tek-budget-progress-fill"
                style={{ width: `${Math.min(Math.max(usage, 0), 100)}%` }}
              />
            </div>

            <div className="tek-budget-overview-bottom">
              <span>{usage.toFixed(1)}% UTILIZED</span>
              <span>{formatCurrency(remaining)} AVAILABLE</span>
            </div>
          </div>

          <div className="tek-budget-overview-side">
            <div className="tek-budget-mini-stat">
              <span>RESOURCE CONSUMED</span>
              <strong>{formatCurrency(totalSpent)}</strong>
              <small><ArrowUpRight size={13} /> TOTAL SPENDING</small>
            </div>
            <div className="tek-budget-mini-stat">
              <span>RESOURCE REMAINING</span>
              <strong>{formatCurrency(remaining)}</strong>
              <small><ArrowDownRight size={13} /> AVAILABLE BALANCE</small>
            </div>
          </div>
        </section>

        <section className="tek-resource-section">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">SYSTEM TELEMETRY / 001</span>
              <h2>Budget statistics</h2>
            </div>
          </div>

          <div className="tek-stats-grid">
            <div className="tek-stat-card">
              <div className="tek-stat-top">
                <span className="tek-stat-icon"><Wallet size={19} /></span>
                <span className="tek-stat-change">ACTIVE</span>
              </div>
              <div className="tek-stat-label">TOTAL BUDGETS</div>
              <h3>{budgetData.length}</h3>
              <div className="tek-stat-foot">RESOURCE ALLOCATION UNITS</div>
            </div>

            <div className="tek-stat-card">
              <div className="tek-stat-top">
                <span className="tek-stat-icon"><Activity size={19} /></span>
                <span className="tek-stat-change">TRACKING</span>
              </div>
              <div className="tek-stat-label">TOTAL SPENT</div>
              <h3>{formatCurrency(totalSpent)}</h3>
              <div className="tek-stat-foot">CURRENT RESOURCE CONSUMPTION</div>
            </div>

            <div className="tek-stat-card">
              <div className="tek-stat-top">
                <span className="tek-stat-icon"><ShieldCheck size={19} /></span>
                <span className="tek-stat-change">AVAILABLE</span>
              </div>
              <div className="tek-stat-label">REMAINING</div>
              <h3>{formatCurrency(remaining)}</h3>
              <div className="tek-stat-foot">UNUSED RESOURCE CAPACITY</div>
            </div>

            <div className="tek-stat-card">
              <div className="tek-stat-top">
                <span className="tek-stat-icon"><Bell size={19} /></span>
                <span className="tek-stat-change">
                  {overBudget + warningBudgets > 0 ? "ATTENTION" : "STABLE"}
                </span>
              </div>
              <div className="tek-stat-label">BUDGET ALERTS</div>
              <h3>{overBudget + warningBudgets}</h3>
              <div className="tek-stat-foot">LIMITS NEEDING ATTENTION</div>
            </div>
          </div>
        </section>

        <section className="tek-panel tek-budget-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">ALLOCATION DATABASE / 002</span>
              <h2>Resource allocation</h2>
              <p>Monitor every category against its assigned spending limit.</p>
            </div>

            <button className="tek-add-button" onClick={() => setShowModal(true)}>
              <Plus size={17} /> Add Budget
            </button>
          </div>

          <div className="tek-budget-grid">
            {budgetData.map((budget) => {
              const percentage = budget.limit > 0
                ? (budget.spent / budget.limit) * 100
                : 0;

              const isOver = percentage > 100;
              const isWarning = percentage >= 80 && !isOver;
              const key = String(budget.name || "").toLowerCase().trim();
              const Icon = budgetIcons[key] || Wallet;
              const color = budgetColors[key] || "cyan";

              return (
                <article className="tek-budget-card" key={budget.id}>
                  <div className="tek-budget-card-top">
                    <div className={`tek-budget-category-icon ${color}`}>
                      <Icon size={20} />
                    </div>

                    <div style={{ display: "flex", alignItems: "center", gap: "9px" }}>
                      <span className={`tek-budget-status ${isOver ? "danger" : isWarning ? "warning" : "safe"}`}>
                        {isOver ? "OVER LIMIT" : isWarning ? "NEAR LIMIT" : "ON TRACK"}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(budget)}
                        title={`Edit ${budget.name} budget`}
                        aria-label={`Edit ${budget.name} budget`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: "8px",
                          borderRadius: "8px",
                          border: "1px solid rgba(65, 210, 255, 0.35)",
                          background: "rgba(20, 130, 180, 0.12)",
                          color: "#55dfff",
                          cursor: "pointer",
                        }}
                      >
                        <Pencil size={15} />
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
                    <strong>{formatCurrency(budget.spent)}</strong>
                    <span>of {formatCurrency(budget.limit)}</span>
                  </div>

                  <div className="tek-budget-card-track">
                    <div
                      className={`tek-budget-card-fill ${isOver ? "danger" : isWarning ? "warning" : ""}`}
                      style={{ width: `${Math.min(Math.max(percentage, 0), 100)}%` }}
                    />
                  </div>

                  <div className="tek-budget-card-footer">
                    <span>{percentage.toFixed(0)}% USED</span>
                    <span>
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
              <p>Create your first budget to start tracking resources.</p>
            </div>
          )}
        </section>

        <footer className="tek-footer">
          <span>LIFELEDGER FINANCIAL SYSTEM</span>
          <span>TEK DATABASE • ALL SYSTEMS OPERATIONAL</span>
        </footer>
      </main>

      {/* ADD BUDGET MODAL */}
      {showModal && (
        <div className="tek-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-eyebrow">RESOURCE CONFIGURATION</span>
                <h2>Create budget</h2>
              </div>
              <button
                className="tek-modal-close"
                onClick={() => setShowModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddBudget}>
              <label>Budget name</label>
              <input
                type="text"
                placeholder="e.g. Education"
                value={newBudget.name}
                onChange={(e) =>
                  setNewBudget({ ...newBudget, name: e.target.value })
                }
                required
              />
              <label>Track spending for</label>
<select
  value={newBudget.category}
  onChange={(e) =>
    setNewBudget({
      ...newBudget,
      category: e.target.value,
    })
  }
>
  <option value="Overall">All expenses (Overall)</option>
  <option value="Food & Dining">Food & Dining</option>
  <option value="Transportation">Transportation</option>
  <option value="Shopping">Shopping</option>
  <option value="Home & Utilities">Home & Utilities</option>
  <option value="Health & Fitness">Health & Fitness</option>
  <option value="Entertainment">Entertainment</option>
  <option value="Other">Other</option>
</select>
              <label>Budget limit ({currency || "INR"})</label>
              <input
                type="number"
                min="1"
                placeholder="Enter budget amount"
                value={newBudget.limit}
                onChange={(e) =>
                  setNewBudget({ ...newBudget, limit: e.target.value })
                }
                required
              />

              <button className="tek-submit-button" type="submit">
                <Plus size={17} /> Create Budget
              </button>
            </form>
          </div>
        </div>
      )}

      {/* EDIT BUDGET MODAL */}
      {showEditModal && editingBudget && (
        <div
          className="tek-modal-overlay"
          onClick={() => setShowEditModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-eyebrow">RESOURCE CONFIGURATION</span>
                <h2>Edit budget</h2>
              </div>

              <button
                className="tek-modal-close"
                onClick={() => setShowEditModal(false)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleUpdateBudget}>
              <label>Budget name</label>
              <input
                type="text"
                value={editingBudget.name}
                disabled
              />
              <label>Track spending for</label>
<select
  value={editCategory}
  onChange={(e) => setEditCategory(e.target.value)}
>
  <option value="Overall">All expenses (Overall)</option>
  <option value="Food & Dining">Food & Dining</option>
  <option value="Transportation">Transportation</option>
  <option value="Shopping">Shopping</option>
  <option value="Home & Utilities">Home & Utilities</option>
  <option value="Health & Fitness">Health & Fitness</option>
  <option value="Entertainment">Entertainment</option>
  <option value="Other">Other</option>
</select>
              <label>New budget limit ({currency || "INR"})</label>
              <input
                type="number"
                min="1"
                placeholder="Enter new budget limit"
                value={editLimit}
                onChange={(e) => setEditLimit(e.target.value)}
                required
              />

              <button className="tek-submit-button" type="submit">
                <Pencil size={17} /> Save Changes
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Budgets;
