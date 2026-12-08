
import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import {
  Wallet, TrendingUp, TrendingDown, PiggyBank,
  LayoutDashboard, Receipt, Target, BarChart3,
  Settings, Bell, ArrowUpRight, MoreHorizontal,
  Sparkles, Activity, ShieldCheck, Zap, Database,
} from "lucide-react";

import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis,
  Tooltip, CartesianGrid, PieChart, Pie, Cell,
} from "recharts";

import { useFinance } from "../context/FinanceContext";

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
  useScrollReveal();

  const {
    transactions = [],
    balance = 0,
    formatCurrency,
  } = useFinance();

  const safeTransactions = Array.isArray(transactions)
    ? transactions
    : [];

  const dashboardData = useMemo(() => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonthIndex = now.getMonth();

    // CURRENT MONTH TRANSACTIONS
    const monthlyTransactions = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);

      return (
        date &&
        date.getFullYear() === currentYear &&
        date.getMonth() === currentMonthIndex
      );
    });

    // MONTHLY INCOME
    const monthlyIncome = monthlyTransactions
      .filter((transaction) =>
        String(transaction.type || "").toLowerCase() === "income"
      )
      .reduce(
        (total, transaction) =>
          total + (Number(transaction.amount) || 0),
        0
      );

    // MONTHLY EXPENSES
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
      if (previous === 0) {
        return null;
      }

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

    // SPENDING INTELLIGENCE
    const topSpendingCategory = spending[0] || null;

    const topCategoryPercentage =
      topSpendingCategory && monthlyExpenses > 0
        ? (topSpendingCategory.value / monthlyExpenses) * 100
        : 0;

    const topThreeCategories = spending.slice(0, 3);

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
    };
  }, [safeTransactions]);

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

          <div className="header-actions">
            <button
              className="icon-button"
              aria-label="Notifications"
              type="button"
            >
              <Bell size={19} />
              <span className="notification-dot" />
            </button>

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
                    <linearGradient
                      id="incomeGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#56e6df"
                        stopOpacity={0.32}
                      />

                      <stop
                        offset="95%"
                        stopColor="#56e6df"
                        stopOpacity={0}
                      />
                    </linearGradient>

                    <linearGradient
                      id="expenseGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#d7b878"
                        stopOpacity={0.25}
                      />

                      <stop
                        offset="95%"
                        stopColor="#d7b878"
                        stopOpacity={0}
                      />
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

              <h3>Spending Intelligence</h3>

              <p>
                Automated analysis of your monthly spending patterns
              </p>
            </div>

            <Sparkles size={22} color="#65E8B5" />
          </div>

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
                  {formatCurrency(
                    dashboardData.topSpendingCategory.value
                  )}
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
              activate TEK Intelligence.
            </p>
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
