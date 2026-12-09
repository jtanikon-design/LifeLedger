
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet, TrendingUp, TrendingDown, PiggyBank,
  LayoutDashboard, Receipt, Target, BarChart3,
  Settings, Bell, ArrowUpRight, MoreHorizontal,
  Sparkles, Activity, ShieldCheck, Zap, Database,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";

import { useFinance } from "../context/FinanceContext";
import API from "../services/api";

const currentMonth = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
}).format(new Date());

const navItems = [
  { name: "Overview", icon: LayoutDashboard, path: "/" },
  { name: "Transactions", icon: Receipt, path: "/transactions" },
  { name: "Budgets", icon: Wallet, path: "/budgets" },
  { name: "Analytics", icon: BarChart3, path: "/analytics" },
  { name: "Goals", icon: Target, path: "/goals" },
  { name: "Settings", icon: Settings, path: "/settings" },
];

const categoryColors = [
  "#65E8B5",
  "#55CFE8",
  "#E8BD72",
  "#8B9DFF",
  "#D68BFF",
  "#FF8F8F",
  "#A5D6A7",
];

const categoryAliases = {
  "food & dining": ["food", "dining", "groceries", "restaurant"],
  transportation: ["transport", "transportation", "travel", "fuel", "commute"],
  shopping: ["online shopping"],
  "home & utilities": ["bills", "utilities", "electricity", "internet", "rent", "home"],
  "health & fitness": ["health", "fitness", "medical", "wellness"],
  entertainment: ["movies", "movie", "games"],
};

function parseTransactionDate(value) {
  if (!value) return null;

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function useScrollReveal() {
  useEffect(() => {
    const elements = document.querySelectorAll(".scroll-reveal");

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle(
            "is-visible",
            entry.isIntersecting
          );
        });
      },
      { threshold: 0.08 }
    );

    elements.forEach((element) => observer.observe(element));

    return () => observer.disconnect();
  }, []);
}

function StatCard({ item, formatCurrency }) {
  const Icon = item.icon;

  const change = item.change;
  const hasComparison = item.change !== undefined;
  const hasPreviousData = hasComparison && change !== null;
  const isIncome = item.color === "income";

  const isPositive = isIncome
    ? change >= 0
    : change <= 0;

  return (
    <article className={`tek-stat-card ${item.color} scroll-reveal`}>
      <div className="tek-stat-top">
        <div className="tek-stat-icon">
          <Icon size={19} />
        </div>

        {hasComparison && (
          <span className="tek-stat-change">
            {hasPreviousData
              ? `${change > 0 ? "+" : ""}${change.toFixed(1)}%`
              : "NO PREVIOUS DATA"}
          </span>
        )}
      </div>

      <span className="tek-stat-label">{item.title}</span>

      <h2>{formatCurrency(item.amount)}</h2>

      <span className="tek-stat-foot">
        <Activity size={12} />
        {!hasComparison
          ? "RESOURCE MONITORING ACTIVE"
          : hasPreviousData
            ? `${isPositive ? "IMPROVED" : "NEEDS ATTENTION"} VS LAST MONTH`
            : "AWAITING PREVIOUS MONTH DATA"}
      </span>
    </article>
  );
}

function TransactionRow({ item, formatCurrency }) {
  const isIncome = String(item.type || "").toLowerCase() === "income";
  const Icon = isIncome ? TrendingUp : Receipt;
  const date = parseTransactionDate(item.date);

  const formattedDate = date
    ? date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Date unavailable";

  return (
    <div className="tek-transaction-row">
      <div className={`tek-transaction-icon ${isIncome ? "income" : "expense"}`}>
        <Icon size={18} />
      </div>

      <div className="tek-transaction-info">
        <strong>{item.title || item.name || "Untitled transaction"}</strong>
        <span>{item.category || "Uncategorized"}</span>
      </div>

      <div className="tek-transaction-date">
        {formattedDate}
      </div>

      <strong className={`tek-transaction-amount ${isIncome ? "income" : "expense"}`}>
        {isIncome ? "+" : "-"}
        {formatCurrency(item.amount)}
      </strong>
    </div>
  );
}

function Dashboard() {
  const navigate = useNavigate();

  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [financialHealthHistory, setFinancialHealthHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  useScrollReveal();

  const {
    transactions = [],
    budgets = [],
    balance = 0,
    formatCurrency,
  } = useFinance();

  const safeTransactions = Array.isArray(transactions)
    ? transactions
    : [];

  const safeBudgets = Array.isArray(budgets)
    ? budgets
    : [];

  // SMART BUDGET ALERT CALCULATIONS
  const budgetAlerts = useMemo(() => {
    return safeBudgets.map((budget) => {
      const budgetCategory = String(
        budget.category || "Overall"
      ).toLowerCase().trim();

      const now = new Date();

      const isOverall =
        budgetCategory === "overall" ||
        budgetCategory === "custom";

      const spent = safeTransactions
        .filter((transaction) => {
          const date = parseTransactionDate(transaction.date);

          const transactionCategory = String(
            transaction.category || ""
          ).toLowerCase().trim();

          const isCurrentMonth =
            date &&
            date.getFullYear() === now.getFullYear() &&
            date.getMonth() === now.getMonth();

          const matchesCategory =
            budgetCategory === transactionCategory ||
            (categoryAliases[budgetCategory] || []).includes(
              transactionCategory
            );

          return (
            String(transaction.type || "").toLowerCase() === "expense" &&
            isCurrentMonth &&
            (isOverall || matchesCategory)
          );
        })
        .reduce(
          (total, transaction) =>
            total + (Number(transaction.amount) || 0),
          0
        );

      const limit = Number(budget.limit) || 0;

      const percentage = limit > 0
        ? (spent / limit) * 100
        : 0;

      let status = "safe";

      if (percentage > 100) {
        status = "danger";
      } else if (percentage >= 80) {
        status = "warning";
      }

      return {
        id: budget.id,
        name: budget.name,
        category: budget.category,
        spent,
        limit,
        percentage,
        status,
      };
    });
  }, [safeBudgets, safeTransactions]);

  const activeBudgetAlerts = budgetAlerts.filter(
    (budget) => budget.status !== "safe"
  );

  // DASHBOARD CALCULATIONS
  const dashboardData = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIndex = now.getMonth();

    const monthlyTransactions = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);

      return (
        date &&
        date.getFullYear() === currentYear &&
        date.getMonth() === currentMonthIndex
      );
    });

    const monthlyIncome = monthlyTransactions
      .filter((transaction) =>
        String(transaction.type || "").toLowerCase() === "income"
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.amount) || 0),
        0
      );

    const monthlyExpenses = monthlyTransactions
      .filter((transaction) =>
        String(transaction.type || "").toLowerCase() === "expense"
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.amount) || 0),
        0
      );

    // PREVIOUS MONTH COMPARISON
    const previousMonthDate = new Date(
      currentYear,
      currentMonthIndex - 1,
      1
    );

    const previousMonthTransactions = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);

      return (
        date &&
        date.getFullYear() === previousMonthDate.getFullYear() &&
        date.getMonth() === previousMonthDate.getMonth()
      );
    });

    const previousMonthIncome = previousMonthTransactions
      .filter((transaction) =>
        String(transaction.type || "").toLowerCase() === "income"
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.amount) || 0),
        0
      );

    const previousMonthExpenses = previousMonthTransactions
      .filter((transaction) =>
        String(transaction.type || "").toLowerCase() === "expense"
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.amount) || 0),
        0
      );

    const calculatePercentageChange = (current, previous) => {
      if (previous === 0) return null;
      return ((current - previous) / previous) * 100;
    };

    const incomeChange = calculatePercentageChange(
      monthlyIncome,
      previousMonthIncome
    );

    const expenseChange = calculatePercentageChange(
      monthlyExpenses,
      previousMonthExpenses
    );

    // LAST SEVEN DAYS CASH FLOW
    const weeklyCashFlow = [];

    for (let i = 6; i >= 0; i--) {
      const day = new Date(
        currentYear,
        currentMonthIndex,
        now.getDate() - i
      );

      const dayTransactions = safeTransactions.filter((transaction) => {
        const date = parseTransactionDate(transaction.date);

        return (
          date &&
          date.getFullYear() === day.getFullYear() &&
          date.getMonth() === day.getMonth() &&
          date.getDate() === day.getDate()
        );
      });

      const income = dayTransactions
        .filter((transaction) =>
          String(transaction.type || "").toLowerCase() === "income"
        )
        .reduce(
          (total, transaction) =>
            total + (Number(transaction.amount) || 0),
          0
        );

      const expense = dayTransactions
        .filter((transaction) =>
          String(transaction.type || "").toLowerCase() === "expense"
        )
        .reduce(
          (total, transaction) =>
            total + (Number(transaction.amount) || 0),
          0
        );

      weeklyCashFlow.push({
        day: day.toLocaleDateString("en-IN", {
          weekday: "short",
        }),
        income,
        expense,
      });
    }

    // MONTHLY SPENDING BY CATEGORY
    const categoryTotals = {};

    monthlyTransactions.forEach((transaction) => {
      if (String(transaction.type || "").toLowerCase() !== "expense") {
        return;
      }

      const category = transaction.category || "Uncategorized";

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        (Number(transaction.amount) || 0);
    });

    const spending = Object.entries(categoryTotals)
      .map(([name, value], index) => ({
        name,
        value,
        color: categoryColors[index % categoryColors.length],
      }))
      .sort((a, b) => b.value - a.value);

    // TEK FINANCIAL HEALTH INTELLIGENCE
    const netCashFlow = monthlyIncome - monthlyExpenses;

    const savingsRate = monthlyIncome > 0
      ? (netCashFlow / monthlyIncome) * 100
      : null;

    let financialInsight = "";

    if (monthlyIncome === 0 && monthlyExpenses === 0) {
      financialInsight = "Add transactions to activate financial health analysis.";
    } else if (monthlyIncome === 0) {
      financialInsight = "You have expenses but no recorded income this month. Review your cash flow.";
    } else if (netCashFlow < 0) {
      financialInsight = "Your expenses exceed your income. Consider reducing non-essential spending.";
    } else if (savingsRate < 20) {
      financialInsight = "Your savings rate is below 20%. Look for opportunities to reduce spending.";
    } else if (savingsRate < 40) {
      financialInsight = "Good progress! You're saving a healthy portion of your monthly income.";
    } else {
      financialInsight = "Excellent financial discipline! You're maintaining a strong savings rate.";
    }

    // SPENDING INTELLIGENCE
    const topSpendingCategory = spending[0] || null;

    const topCategoryPercentage =
      topSpendingCategory && monthlyExpenses > 0
        ? (topSpendingCategory.value / monthlyExpenses) * 100
        : 0;

    const topThreeCategories = spending.slice(0, 3);

    // TEK FINANCIAL HEALTH SCORE
    const savingsScore =
      savingsRate === null
        ? 0
        : savingsRate >= 40
          ? 40
          : savingsRate >= 30
            ? 35
            : savingsRate >= 20
              ? 30
              : savingsRate >= 10
                ? 20
                : savingsRate > 0
                  ? 10
                  : 0;

    const cashFlowScore =
      monthlyIncome <= 0
        ? 0
        : netCashFlow >= 0
          ? 25
          : 0;

    const scoredBudgets = budgetAlerts.filter(
      (budget) => budget.limit > 0
    );

    const budgetScore =
      scoredBudgets.length === 0
        ? 0
        : Math.round(
            scoredBudgets.reduce((total, budget) => {
              const percentage = budget.percentage;

              let score;

              if (percentage <= 80) {
                score = 25;
              } else if (percentage <= 100) {
                score = 25 - ((percentage - 80) / 20) * 10;
              } else if (percentage <= 120) {
                score = 15 - ((percentage - 100) / 20) * 15;
              } else {
                score = 0;
              }

              return total + score;
            }, 0) / scoredBudgets.length
          );

    const spendingDisciplineScore =
      monthlyIncome <= 0
        ? 0
        : monthlyExpenses / monthlyIncome <= 0.5
          ? 10
          : monthlyExpenses / monthlyIncome <= 0.7
            ? 8
            : monthlyExpenses / monthlyIncome <= 0.9
              ? 5
              : 0;

    const hasFinancialData =
      monthlyIncome > 0 && monthlyTransactions.length > 0;

    const financialHealthScore = hasFinancialData
      ? savingsScore +
        cashFlowScore +
        budgetScore +
        spendingDisciplineScore
      : null;

    const financialHealthStatus =
      financialHealthScore === null
        ? "Insufficient Data"
        : financialHealthScore >= 80
          ? "Excellent"
          : financialHealthScore >= 60
            ? "Good"
            : financialHealthScore >= 40
              ? "Fair"
              : "Needs Attention";

    // RECENT TRANSACTIONS
    const recentTransactions = [...safeTransactions]
      .sort((a, b) => {
        const dateA = parseTransactionDate(a.date)?.getTime() || 0;
        const dateB = parseTransactionDate(b.date)?.getTime() || 0;

        return dateB - dateA;
      })
      .slice(0, 5);

    return {
      monthlyIncome,
      monthlyExpenses,
      previousMonthIncome,
      previousMonthExpenses,
      incomeChange,
      expenseChange,
      weeklyCashFlow,
      spending,
      topSpendingCategory,
      topCategoryPercentage,
      topThreeCategories,
      recentTransactions,
      netCashFlow,
      savingsRate,
      financialInsight,
      financialHealthScore,
      financialHealthStatus,
      savingsScore,
      cashFlowScore,
      budgetScore,
      spendingDisciplineScore,
    };
  }, [safeTransactions, budgetAlerts]);

  // LOAD TEK FINANCIAL HEALTH HISTORY
  useEffect(() => {
    let isMounted = true;

    const loadFinancialHealthHistory = async () => {
      try {
        const response = await API.get("/financial-health");

        if (isMounted && response.data.success) {
          setFinancialHealthHistory(
            Array.isArray(response.data.history)
              ? response.data.history
              : []
          );
        }
      } catch (error) {
        console.error(
          "Unable to load financial health history:",
          error
        );
      } finally {
        if (isMounted) {
          setHistoryLoading(false);
        }
      }
    };

    loadFinancialHealthHistory();

    return () => {
      isMounted = false;
    };
  }, []);

  // SAVE MONTHLY TEK FINANCIAL HEALTH SCORE
  useEffect(() => {
    if (dashboardData.financialHealthScore === null) {
      return;
    }

    const now = new Date();

    const month = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    const scoreData = {
      month,
      score: dashboardData.financialHealthScore,
      savingsScore: dashboardData.savingsScore,
      cashFlowScore: dashboardData.cashFlowScore,
      budgetScore: dashboardData.budgetScore,
      disciplineScore: dashboardData.spendingDisciplineScore,
      monthlyIncome: dashboardData.monthlyIncome,
      monthlyExpenses: dashboardData.monthlyExpenses,
      savingsRate: dashboardData.savingsRate,
    };

    let isMounted = true;

    API.post("/financial-health", scoreData)
      .then((response) => {
        if (isMounted && response.data.record) {
          setFinancialHealthHistory((previous) => {
            const updated = previous.filter(
              (item) => item.month !== response.data.record.month
            );

            return [response.data.record, ...updated].sort(
              (a, b) => b.month.localeCompare(a.month)
            );
          });
        }
      })
      .catch((error) => {
        console.error("Unable to save financial health score:", error);
      });

    return () => {
      isMounted = false;
    };
  }, [dashboardData]);

  // PREPARE TEK SCORE HISTORY FOR CHART
  const historyChartData = useMemo(() => {
    return [...financialHealthHistory]
      .reverse()
      .map((item) => ({
        month: new Date(
          Number(item.month.slice(0, 4)),
          Number(item.month.slice(5, 7)) - 1,
          1
        ).toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        score: item.score,
      }));
  }, [financialHealthHistory]);

  // RESOURCE MONITOR CARDS
  const stats = [
    {
      title: "Monthly Income",
      amount: dashboardData.monthlyIncome,
      change: dashboardData.incomeChange,
      icon: TrendingUp,
      color: "income",
    },
    {
      title: "Monthly Expenses",
      amount: dashboardData.monthlyExpenses,
      change: dashboardData.expenseChange,
      icon: TrendingDown,
      color: "expense",
    },
    {
      title: "Total Savings",
      amount: balance,
      icon: PiggyBank,
      color: "savings",
    },
  ];

  const handleNavigation = (item) => {
    if (item.path) navigate(item.path);
  };

  return (
    <div className="fintech-app tek-dashboard">
      <aside className="premium-sidebar tek-sidebar">
        <div className="premium-brand">
          <div className="brand-symbol">
            <Wallet size={21} />
          </div>

          <span>
            LifeLedger<span className="brand-dot">.</span>
          </span>
        </div>

        <div className="tek-system-status">
          <span className="tek-status-light" />
          TEK SYSTEM ONLINE
        </div>

        <div className="nav-section-label">
          COMMAND CENTER
        </div>

        <nav className="premium-nav" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.name === "Overview";

            return (
              <button
                key={item.name}
                type="button"
                className={`premium-nav-item ${isActive ? "selected" : ""}`}
                onClick={() => handleNavigation(item)}
                aria-current={isActive ? "page" : undefined}
              >
                <Icon size={19} />
                <span>{item.name}</span>
                {isActive && <span className="tek-nav-indicator" />}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-upgrade tek-intelligence">
          <div className="tek-card-icon">
            <Sparkles size={20} />
          </div>

          <h4>TEK Intelligence</h4>

          <p>
            Discover patterns, monitor resources and make
            smarter financial decisions.
          </p>

          <button
            type="button"
            onClick={() => navigate("/transactions")}
          >
            Access inventory ↗
          </button>
        </div>

        <div className="sidebar-profile">
          <div className="profile-avatar">L</div>

          <div>
            <strong>My Account</strong>
            <span>Personal workspace</span>
          </div>

          <MoreHorizontal size={20} />
        </div>
      </aside>

      <main className="premium-main tek-main">
        <header className="premium-header tek-header">
          <div>
            <span className="header-eyebrow">
              SURVIVOR FINANCIAL SYSTEM
            </span>

            <h1>Command Center</h1>
          </div>

          {/* TEK NOTIFICATION CENTER */}
          <div
            className="header-actions"
            style={{
              position: "relative",
              overflow: "visible",
              zIndex: 1000,
            }}
          >
            <button
              className="icon-button"
              aria-label="Notifications"
              aria-expanded={notificationsOpen}
              type="button"
              onClick={() => setNotificationsOpen((previous) => !previous)}
              style={{ position: "relative" }}
            >
              <Bell size={19} />

              {activeBudgetAlerts.length > 0 && (
                <span className="notification-dot" />
              )}
            </button>

            {notificationsOpen && (
              <div
                style={{
                  position: "absolute",
                  top: "55px",
                  right: "0",
                  width: "340px",
                  maxWidth: "calc(100vw - 40px)",
                  padding: "18px",
                  borderRadius: "12px",
                  background: "#102126",
                  border: "1px solid rgba(0, 217, 255, 0.3)",
                  boxShadow: "0 12px 35px rgba(0,0,0,0.45)",
                  zIndex: 9999,
                  overflow: "visible",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "16px",
                  }}
                >
                  <strong style={{ color: "#e5ffff", fontSize: "14px" }}>
                    TEK NOTIFICATIONS
                  </strong>

                  <span style={{ color: "#00d9ff", fontSize: "11px" }}>
                    {activeBudgetAlerts.length} ALERTS
                  </span>
                </div>

                {activeBudgetAlerts.length === 0 ? (
                  <p style={{ color: "#8999aa", fontSize: "13px", margin: 0 }}>
                    All systems stable. No budget alerts detected.
                  </p>
                ) : (
                  <div style={{ display: "grid", gap: "12px" }}>
                    {activeBudgetAlerts.map((budget) => (
                      <div
                        key={budget.id}
                        style={{
                          padding: "12px",
                          borderRadius: "8px",
                          background: "rgba(255,255,255,0.035)",
                          borderLeft: `3px solid ${
                            budget.percentage >= 100 ? "#ff6262" : "#ffbd4a"
                          }`,
                        }}
                      >
                        <strong
                          style={{
                            display: "block",
                            color: budget.percentage >= 100 ? "#ff7777" : "#ffbd4a",
                            fontSize: "12px",
                            marginBottom: "5px",
                          }}
                        >
                          {budget.percentage > 100
                            ? "OVERSPENDING ALERT"
                            : budget.percentage >= 100
                              ? "BUDGET LIMIT REACHED"
                              : "BUDGET WARNING"}
                        </strong>

                        <span style={{ color: "#e5ffff", fontSize: "13px" }}>
                          {budget.name}
                        </span>

                        <p
                          style={{
                            color: "#8999aa",
                            fontSize: "11px",
                            margin: "5px 0 0",
                          }}
                        >
                          {formatCurrency(budget.spent)} spent of{" "}
                          {formatCurrency(budget.limit)} (
                          {Math.round(budget.percentage)}%)
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="header-date">
              {currentMonth}
            </div>

            <div className="header-avatar">L</div>
          </div>
        </header>

        {/* ENERGY CORE */}
        <section className="tek-energy-core scroll-reveal">
          <div className="tek-core-grid" />

          <div className="tek-core-left">
            <div className="tek-section-label">
              <span className="tek-pulse" />
              PRIMARY RESOURCE SYSTEM
            </div>

            <h2>
              Your financial
              <br />
              <span>energy core.</span>
            </h2>

            <p>
              Monitor your resources. Control your spending.
              Build your financial future.
            </p>

            <div className="tek-core-status">
              <ShieldCheck size={15} />
              FINANCIAL SYSTEM STABLE
            </div>
          </div>

          <div className="tek-core-visual">
            <div className="tek-orbit orbit-one" />
            <div className="tek-orbit orbit-two" />
            <div className="tek-orbit orbit-three" />

            <div className="tek-core-circle">
              <Zap size={35} />
            </div>

            <div className="tek-core-caption">
              RESOURCE POWER
            </div>
          </div>

          <div className="tek-core-balance">
            <span>AVAILABLE BALANCE</span>

            <h2>{formatCurrency(balance)}</h2>

            <div className="tek-balance-growth">
              <ArrowUpRight size={16} />
              LIVE FINANCIAL BALANCE
            </div>
          </div>

          <div className="tek-core-corner top-left" />
          <div className="tek-core-corner bottom-right" />
        </section>

        {/* RESOURCE MONITOR */}
        <section className="tek-resource-section scroll-reveal">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-label">
                SYSTEM TELEMETRY
              </span>

              <h3>Resource Monitor</h3>
            </div>

            <span className="tek-live-label">
              <span className="tek-status-light" />
              LIVE DATA
            </span>
          </div>

          <div className="tek-stats-grid">
            {stats.map((item) => (
              <StatCard
                key={item.title}
                item={item}
                formatCurrency={formatCurrency}
              />
            ))}
          </div>
        </section>

        {/* CASH FLOW AND SPENDING BREAKDOWN */}
        <section className="premium-charts tek-charts scroll-reveal">
          <article className="premium-panel tek-panel cashflow-panel">
            <div className="premium-panel-heading">
              <div>
                <span className="tek-section-label">
                  RESOURCE MONITOR
                </span>

                <h3>Cash flow</h3>

                <p>Income vs expenses over the last 7 days</p>
              </div>

              <button className="period-button" type="button">
                Last 7 days⌄
              </button>
            </div>

            <div className="chart-legend">
              <span>
                <i className="legend-income" />
                Income
              </span>

              <span>
                <i className="legend-expense" />
                Expenses
              </span>
            </div>

            <div className="cashflow-chart">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={dashboardData.weeklyCashFlow}
                  margin={{ top: 10, right: 8, left: 0, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="incomeGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#56e6df" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#56e6df" stopOpacity={0} />
                    </linearGradient>

                    <linearGradient id="expenseGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#d7b878" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#d7b878" stopOpacity={0} />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="#244247"
                    strokeDasharray="4 5"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="day"
                    axisLine={false}
                    tickLine={false}
                    tick={{ fill: "#91aeb0", fontSize: 12 }}
                  />

                  <YAxis hide />

                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                    contentStyle={{
                      background: "#102126",
                      border: "1px solid #56e6df",
                      borderRadius: 8,
                      color: "#e5ffff",
                    }}
                  />

                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#56e6df"
                    strokeWidth={3}
                    fill="url(#incomeGradient)"
                    activeDot={{ r: 5 }}
                    animationDuration={1600}
                  />

                  <Area
                    type="monotone"
                    dataKey="expense"
                    name="Expenses"
                    stroke="#d7b878"
                    strokeWidth={3}
                    fill="url(#expenseGradient)"
                    activeDot={{ r: 5 }}
                    animationDuration={1800}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </article>

          <article className="premium-panel tek-panel spending-panel">
            <div className="premium-panel-heading">
              <div>
                <span className="tek-section-label">
                  RESOURCE ALLOCATION
                </span>

                <h3>Spending breakdown</h3>

                <p>Where your money goes</p>
              </div>

              <button
                className="more-button"
                aria-label="More spending options"
                type="button"
              >
                <MoreHorizontal />
              </button>
            </div>

            <div className="spending-chart">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dashboardData.spending}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={90}
                    paddingAngle={5}
                    animationDuration={1500}
                  >
                    {dashboardData.spending.map((item) => (
                      <Cell
                        key={item.name}
                        fill={item.color}
                        stroke="transparent"
                      />
                    ))}
                  </Pie>

                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                    contentStyle={{
                      background: "#102126",
                      border: "1px solid #56e6df",
                      borderRadius: 8,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="donut-center">
                <span>TOTAL SPENT</span>

                <strong>
                  {formatCurrency(dashboardData.monthlyExpenses)}
                </strong>
              </div>
            </div>

            <div className="spending-legend">
              {dashboardData.spending.map((item) => (
                <div key={item.name}>
                  <span>
                    <i style={{ background: item.color }} />
                    {item.name}
                  </span>

                  <strong>{formatCurrency(item.value)}</strong>
                </div>
              ))}

              {dashboardData.spending.length === 0 && (
                <p>No expense records available yet.</p>
              )}
            </div>
          </article>
        </section>

        {/* SPENDING INTELLIGENCE */}
        <section className="premium-panel tek-panel scroll-reveal">
          <div className="premium-panel-heading">
            <div>
              <span className="tek-section-label">
                TEK FINANCIAL INTELLIGENCE
              </span>

              <p>
                Automated analysis of your financial activity and spending patterns
              </p>
            </div>

            <Sparkles size={22} color="#65E8B5" />
          </div>

          {/* FINANCIAL HEALTH SCORE */}
          <div
            style={{
              marginTop: "22px",
              marginBottom: "22px",
              padding: "22px",
              borderRadius: "14px",
              border: "1px solid rgba(101, 232, 181, 0.3)",
              background: "linear-gradient(135deg, rgba(101, 232, 181, 0.09), rgba(30, 80, 100, 0.12))",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: "16px",
                flexWrap: "wrap",
              }}
            >
              <div>
                <span className="tek-section-label">
                  TEK FINANCIAL HEALTH INDEX
                </span>

                <h2
                  style={{
                    fontSize: "38px",
                    margin: "8px 0",
                    color: "#65E8B5",
                  }}
                >
                  {dashboardData.financialHealthScore === null
                    ? "--"
                    : dashboardData.financialHealthScore}
                  <span style={{ fontSize: "16px", color: "#AAB6C5" }}>
                    /100
                  </span>
                </h2>

                <strong>{dashboardData.financialHealthStatus}</strong>
              </div>

              <ShieldCheck size={46} color="#65E8B5" />
            </div>

            <div
              style={{
                height: "10px",
                marginTop: "18px",
                overflow: "hidden",
                borderRadius: "20px",
                background: "rgba(255,255,255,0.1)",
              }}
            >
              <div
                style={{
                  height: "100%",
                  width: `${dashboardData.financialHealthScore ?? 0}%`,
                  borderRadius: "20px",
                  background: "linear-gradient(90deg, #36B98A, #65E8B5)",
                  transition: "width 0.5s ease",
                }}
              />
            </div>

            <p style={{ fontSize: "12px", marginTop: "12px" }}>
              Your financial performance is evaluated across four key indicators.
            </p>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
                gap: "12px",
                marginTop: "18px",
              }}
            >
              {[
                ["Savings", dashboardData.savingsScore, 40],
                ["Cash Flow", dashboardData.cashFlowScore, 25],
                ["Budget Control", dashboardData.budgetScore, 25],
                ["Spending Discipline", dashboardData.spendingDisciplineScore, 10],
              ].map(([label, score, maximum]) => (
                <div
                  key={label}
                  style={{
                    padding: "12px",
                    borderRadius: "9px",
                    background: "rgba(0,0,0,0.16)",
                  }}
                >
                  <span className="tek-section-label">{label}</span>

                  <h3 style={{ margin: "8px 0 0", color: "#65E8B5" }}>
                    {score}
                    <span style={{ fontSize: "12px", color: "#AAB6C5" }}>
                      /{maximum}
                    </span>
                  </h3>
                </div>
              ))}
            </div>
          </div>

          <h3>Financial Health Analysis</h3>

          {/* FINANCIAL HEALTH METRICS */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: "14px",
              marginBottom: "22px",
            }}
          >
            <div
              style={{
                padding: "18px",
                borderRadius: "12px",
                background: "rgba(101, 232, 181, 0.06)",
                border: "1px solid rgba(101, 232, 181, 0.2)",
              }}
            >
              <span className="tek-section-label">NET CASH FLOW</span>

              <h2
                style={{
                  color: dashboardData.netCashFlow >= 0 ? "#65E8B5" : "#FF7777",
                  margin: "12px 0 0",
                }}
              >
                {formatCurrency(dashboardData.netCashFlow)}
              </h2>
            </div>

            <div
              style={{
                padding: "18px",
                borderRadius: "12px",
                background: "rgba(101, 232, 181, 0.06)",
                border: "1px solid rgba(101, 232, 181, 0.2)",
              }}
            >
              <span className="tek-section-label">SAVINGS RATE</span>

              <h2
                style={{
                  color:
                    dashboardData.savingsRate === null
                      ? "#AAB6C5"
                      : dashboardData.savingsRate >= 20
                        ? "#65E8B5"
                        : "#FFB86B",
                  margin: "12px 0 0",
                }}
              >
                {dashboardData.savingsRate === null
                  ? "N/A"
                  : `${dashboardData.savingsRate.toFixed(1)}%`}
              </h2>
            </div>
          </div>

          {/* TEK RECOMMENDATION */}
          <div
            style={{
              padding: "20px",
              marginBottom: "22px",
              border: "1px solid rgba(101, 232, 181, 0.25)",
              borderRadius: "12px",
              background: "rgba(101, 232, 181, 0.06)",
            }}
          >
            <span className="tek-section-label">
              <Sparkles size={13} style={{ display: "inline", marginRight: "6px" }} />
              TEK FINANCIAL RECOMMENDATION
            </span>

            <p style={{ marginBottom: 0, lineHeight: 1.7 }}>
              {dashboardData.financialInsight}
            </p>
          </div>

          {/* SPENDING INTELLIGENCE */}
          {dashboardData.topSpendingCategory ? (
            <>
              <div
                style={{
                  padding: "20px",
                  marginBottom: "22px",
                  border: "1px solid rgba(101, 232, 181, 0.25)",
                  borderRadius: "12px",
                  background: "rgba(101, 232, 181, 0.06)",
                }}
              >
                <span className="tek-section-label">
                  HIGHEST SPENDING CATEGORY
                </span>

                <h2 style={{ margin: "12px 0 5px" }}>
                  {dashboardData.topSpendingCategory.name}
                </h2>

                <h3 style={{ color: "#65E8B5", margin: 0 }}>
                  {formatCurrency(dashboardData.topSpendingCategory.value)}
                </h3>

                <p>
                  {dashboardData.topCategoryPercentage.toFixed(1)}% of your
                  monthly expenses
                </p>
              </div>

              <span className="tek-section-label">
                TOP SPENDING CATEGORIES
              </span>

              <div className="spending-legend">
                {dashboardData.topThreeCategories.map((item) => {
                  const percentage =
                    dashboardData.monthlyExpenses > 0
                      ? (item.value / dashboardData.monthlyExpenses) * 100
                      : 0;

                  return (
                    <div key={item.name}>
                      <span>
                        <i style={{ background: item.color }} />
                        {item.name} ({percentage.toFixed(1)}%)
                      </span>

                      <strong>{formatCurrency(item.value)}</strong>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p>
              No spending insights available yet. Add an expense to
              activate spending analysis.
            </p>
          )}
        </section>

        {/* TEK FINANCIAL HEALTH HISTORY */}
        <section className="premium-panel tek-panel scroll-reveal" style={{ marginTop: "28px" }}>
          <div className="premium-panel-heading">
            <div>
              <span className="tek-section-label">
                TEK PERFORMANCE ARCHIVE
              </span>

              <h3>Financial Health History</h3>

              <p>Your monthly financial health score over time.</p>
            </div>

            <Activity size={22} color="#65E8B5" />
          </div>

          {historyLoading ? (
            <p style={{ color: "#8999aa", fontSize: "13px" }}>
              Loading financial history...
            </p>
          ) : historyChartData.length === 0 ? (
            <p style={{ color: "#8999aa", fontSize: "13px" }}>
              Your monthly score history will appear here once your first
              financial health score is saved.
            </p>
          ) : (
            <>
              <div style={{ height: "260px", marginTop: "20px" }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={historyChartData}
                    margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid
                      stroke="#244247"
                      strokeDasharray="4 5"
                      vertical={false}
                    />

                    <XAxis
                      dataKey="month"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#91aeb0", fontSize: 12 }}
                    />

                    <YAxis
                      domain={[0, 100]}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fill: "#91aeb0", fontSize: 12 }}
                    />

                    <Tooltip
                      formatter={(value) => [`${value}/100`, "Health Score"]}
                      contentStyle={{
                        background: "#102126",
                        border: "1px solid #56e6df",
                        borderRadius: 8,
                        color: "#e5ffff",
                      }}
                    />

                    <Line
                      type="monotone"
                      dataKey="score"
                      name="Health Score"
                      stroke="#65E8B5"
                      strokeWidth={3}
                      dot={{ r: 5, fill: "#65E8B5" }}
                      activeDot={{ r: 7 }}
                      animationDuration={1200}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>

              <p style={{ color: "#8999aa", fontSize: "11px", marginTop: "12px" }}>
                One record is maintained per month. Your current month's
                record updates as your financial activity changes.
              </p>
            </>
          )}
        </section>

        {/* TEK SMART BUDGET MONITOR */}
        <section
          className="scroll-reveal"
          style={{
            marginTop: "32px",
            marginBottom: "28px",
            padding: "24px",
            borderRadius: "14px",
            border: "1px solid rgba(0, 220, 255, 0.2)",
            background: "linear-gradient(135deg, rgba(0, 35, 48, 0.55), rgba(10, 18, 30, 0.85))",
            boxShadow: "0 0 25px rgba(0, 200, 255, 0.05)",
          }}
        >
          <div style={{ marginBottom: "20px" }}>
            <div
              style={{
                color: "#00d9ff",
                fontSize: "11px",
                fontWeight: 800,
                letterSpacing: "2px",
              }}
            >
              TEK FINANCIAL ALERTS
            </div>

            <h2 style={{ margin: "8px 0", fontSize: "21px" }}>
              SMART BUDGET MONITOR
            </h2>

            <p style={{ color: "#8999aa", fontSize: "13px", margin: 0 }}>
              Monitoring your current month's spending limits.
            </p>

            <p style={{ color: "#00d9ff", fontSize: "12px", marginTop: "10px" }}>
              {activeBudgetAlerts.length} budget
              {activeBudgetAlerts.length === 1 ? "" : "s"} need attention
            </p>
          </div>

          {budgetAlerts.length === 0 ? (
            <p style={{ color: "#8999aa", fontSize: "13px" }}>
              No budgets configured. Create a budget to activate TEK alerts.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "14px" }}>
              {budgetAlerts.map((budget) => {
                const isDanger = budget.status === "danger";
                const isWarning = budget.status === "warning";

                const statusColor = isDanger
                  ? "#ff6262"
                  : isWarning
                    ? "#ffbd4a"
                    : "#35d99a";

                const statusText = isDanger
                  ? "OVER BUDGET"
                  : isWarning
                    ? "NEAR LIMIT"
                    : "ON TRACK";

                return (
                  <div
                    key={budget.id}
                    style={{
                      padding: "16px",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.025)",
                      border: `1px solid ${statusColor}35`,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "12px",
                        flexWrap: "wrap",
                        marginBottom: "12px",
                      }}
                    >
                      <div>
                        <strong style={{ color: "#e6f2fa", fontSize: "14px" }}>
                          {budget.name}
                        </strong>

                        <div style={{ color: "#8999aa", fontSize: "11px", marginTop: "4px" }}>
                          {budget.category === "Overall" || budget.category === "Custom"
                            ? "All expenses"
                            : `Tracking: ${budget.category}`}
                        </div>
                      </div>

                      <span
                        style={{
                          color: statusColor,
                          fontSize: "10px",
                          fontWeight: 800,
                          letterSpacing: "1px",
                        }}
                      >
                        {statusText}
                      </span>
                    </div>

                    <div
                      style={{
                        height: "7px",
                        background: "rgba(255,255,255,0.08)",
                        borderRadius: "20px",
                        overflow: "hidden",
                        marginBottom: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: `${Math.min(budget.percentage, 100)}%`,
                          height: "100%",
                          background: statusColor,
                          borderRadius: "20px",
                          transition: "width 0.4s ease",
                        }}
                      />
                    </div>

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: "10px",
                        color: "#9aabba",
                        fontSize: "12px",
                      }}
                    >
                      <span>
                        {formatCurrency(budget.spent)} / {formatCurrency(budget.limit)}
                      </span>

                      <strong style={{ color: statusColor }}>
                        {Math.round(budget.percentage)}%
                      </strong>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* TRANSACTION INVENTORY */}
        <section className="premium-panel tek-panel recent-panel scroll-reveal">
          <div className="premium-panel-heading">
            <div>
              <span className="tek-section-label">
                ACTIVITY DATABASE
              </span>

              <h3>Transaction inventory</h3>

              <p>Your latest financial activity</p>
            </div>

            <button
              className="view-all"
              type="button"
              onClick={() => navigate("/transactions")}
            >
              View all transactions ↗
            </button>
          </div>

          <div className="tek-database-bar">
            <Database size={15} />

            <span>FINANCIAL RECORDS</span>

            <span className="tek-record-count">
              {safeTransactions.length} RECORDS
            </span>
          </div>

          <div className="transaction-table">
            {dashboardData.recentTransactions.length > 0 ? (
              dashboardData.recentTransactions.map((item) => (
                <TransactionRow
                  key={item.id}
                  item={item}
                  formatCurrency={formatCurrency}
                />
              ))
            ) : (
              <p>
                No transactions recorded yet. Add your first transaction
                to get started.
              </p>
            )}
          </div>
        </section>

        {/* FOOTER */}
        <footer className="premium-footer tek-footer scroll-reveal">
          <span>LifeLedger © {new Date().getFullYear()}</span>

          <span>
            TEK FINANCIAL SYSTEM{" "}
            <span className="tek-footer-dot">✦</span>
          </span>
        </footer>
      </main>
    </div>
  );
}

export default Dashboard;
