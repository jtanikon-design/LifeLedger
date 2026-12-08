
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  LayoutDashboard,
  Receipt,
  Wallet,
  Target,
  BarChart3,
  Settings,
  Bell,
  Activity,
  Zap,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  CalendarDays,
  PieChart as PieIcon,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";

import { useFinance } from "../context/FinanceContext";

const categoryColors = [
  "#56e6df",
  "#8b83ff",
  "#65a9ff",
  "#65db9b",
  "#ffb86c",
  "#e783c5",
  "#ff8585",
];

function parseTransactionDate(value) {
  if (!value) return null;

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

function Analytics() {
  const navigate = useNavigate();
  const [period, setPeriod] = useState("6M");

  const {
    transactions = [],
    formatCurrency,
    currency,
  } = useFinance();

  const safeTransactions = Array.isArray(transactions)
    ? transactions
    : [];

  const formatCompact = (amount) => {
    const absoluteAmount = Math.abs(Number(amount) || 0);
    const formatted = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      notation: "compact",
      maximumFractionDigits: 0,
    }).format(absoluteAmount);

    return `${Number(amount) < 0 ? "-" : ""}${formatted}`;
  };

  const analyticsData = useMemo(() => {
    const now = new Date();

    // Generate the previous six calendar months.
    const monthlyData = [];

    for (let i = 5; i >= 0; i--) {
      const monthDate = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      const monthTransactions = safeTransactions.filter((transaction) => {
        const date = parseTransactionDate(transaction.date);

        return (
          date &&
          date.getFullYear() === monthDate.getFullYear() &&
          date.getMonth() === monthDate.getMonth()
        );
      });

      const income = monthTransactions
        .filter(
          (transaction) =>
            String(transaction.type || "").toLowerCase() === "income"
        )
        .reduce(
          (sum, transaction) =>
            sum + (Number(transaction.amount) || 0),
          0
        );

      const expenses = monthTransactions
        .filter(
          (transaction) =>
            String(transaction.type || "").toLowerCase() === "expense"
        )
        .reduce(
          (sum, transaction) =>
            sum + (Number(transaction.amount) || 0),
          0
        );

      monthlyData.push({
        month: monthDate
          .toLocaleDateString("en-IN", { month: "short" })
          .toUpperCase(),
        income,
        expenses,
      });
    }

    const monthsToShow =
      period === "1M" ? 1 : period === "3M" ? 3 : 6;

    const selectedData = monthlyData.slice(-monthsToShow);

    const selectedStart = new Date(
      now.getFullYear(),
      now.getMonth() - monthsToShow + 1,
      1
    );

    const selectedTransactions = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);

      return (
        date &&
        date >= selectedStart &&
        date < new Date(
          now.getFullYear(),
          now.getMonth() + 1,
          1
        )
      );
    });

    const selectedIncome = selectedData.reduce(
      (sum, item) => sum + item.income,
      0
    );

    const selectedExpenses = selectedData.reduce(
      (sum, item) => sum + item.expenses,
      0
    );

    const selectedSavings = selectedIncome - selectedExpenses;

    const savingsRate = selectedIncome
      ? (selectedSavings / selectedIncome) * 100
      : 0;

    // Calculate category spending for the selected period.
    const categoryTotals = {};

    selectedTransactions.forEach((transaction) => {
      if (
        String(transaction.type || "").toLowerCase() !== "expense"
      ) {
        return;
      }

      const category = transaction.category || "Uncategorized";

      categoryTotals[category] =
        (categoryTotals[category] || 0) +
        (Number(transaction.amount) || 0);
    });

    const categoryData = Object.entries(categoryTotals)
      .map(([name, value], index) => ({
        name,
        value,
        color: categoryColors[index % categoryColors.length],
      }))
      .sort((a, b) => b.value - a.value);

    // Calculate Monday-to-Sunday spending for the current week.
    const today = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    );

    const dayOfWeek = today.getDay();
    const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;

    const monday = new Date(today);
    monday.setDate(today.getDate() + mondayOffset);

    const weeklyData = [];

    for (let i = 0; i < 7; i++) {
      const day = new Date(monday);
      day.setDate(monday.getDate() + i);

      const amount = safeTransactions
        .filter((transaction) => {
          const date = parseTransactionDate(transaction.date);

          return (
            date &&
            date.getFullYear() === day.getFullYear() &&
            date.getMonth() === day.getMonth() &&
            date.getDate() === day.getDate() &&
            String(transaction.type || "").toLowerCase() === "expense"
          );
        })
        .reduce(
          (sum, transaction) =>
            sum + (Number(transaction.amount) || 0),
          0
        );

      weeklyData.push({
        day: day
          .toLocaleDateString("en-IN", { weekday: "short" })
          .toUpperCase(),
        amount,
      });
    }

    const topCategory = categoryData[0] || null;

    return {
      selectedData,
      selectedIncome,
      selectedExpenses,
      selectedSavings,
      savingsRate,
      categoryData,
      weeklyData,
      topCategory,
    };
  }, [safeTransactions, period]);

  const {
    selectedData,
    selectedIncome,
    selectedExpenses,
    selectedSavings,
    savingsRate,
    categoryData,
    weeklyData,
    topCategory,
  } = analyticsData;

  return (
    <div className="tek-dashboard tek-transactions tek-analytics">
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

          <button className="tek-nav-item active">
            <BarChart3 size={18} />
            <span>Analytics</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/goals")}
          >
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
              <Activity size={13} /> FINANCIAL INTELLIGENCE SYSTEM
            </div>
            <h1>Analytics Center</h1>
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
              <ShieldCheck size={14} /> FINANCIAL INTELLIGENCE
            </div>

            <h2>
              Financial <span>Telemetry.</span>
            </h2>

            <p>
              Decode your financial patterns. Monitor performance.
              Make smarter resource decisions.
            </p>
          </div>

          <div className="tek-intro-icon">
            <BarChart3 size={42} />
          </div>
        </section>

        <section className="tek-analytics-controls">
          <div>
            <span className="tek-section-eyebrow">
              PERFORMANCE MONITOR
            </span>
            <h2>Financial overview</h2>
          </div>

          <div className="tek-period-selector">
            {["1M", "3M", "6M"].map((item) => (
              <button
                key={item}
                className={period === item ? "active" : ""}
                onClick={() => setPeriod(item)}
                type="button"
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        <section className="tek-stats-grid">
          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon">
                <TrendingUp size={19} />
              </span>
              <span className="tek-stat-change">INFLOW</span>
            </div>

            <div className="tek-stat-label">TOTAL INCOME</div>
            <h3>{formatCurrency(selectedIncome)}</h3>
            <div className="tek-stat-foot">SELECTED PERIOD</div>
          </div>

          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon">
                <TrendingDown size={19} />
              </span>
              <span className="tek-stat-change">OUTFLOW</span>
            </div>

            <div className="tek-stat-label">TOTAL EXPENSES</div>
            <h3>{formatCurrency(selectedExpenses)}</h3>
            <div className="tek-stat-foot">SELECTED PERIOD</div>
          </div>

          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon">
                <ShieldCheck size={19} />
              </span>
              <span className="tek-stat-change">RETAINED</span>
            </div>

            <div className="tek-stat-label">NET SAVINGS</div>
            <h3>{formatCurrency(selectedSavings)}</h3>
            <div className="tek-stat-foot">
              INCOME MINUS EXPENSES
            </div>
          </div>

          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon">
                <Activity size={19} />
              </span>
              <span className="tek-stat-change">EFFICIENCY</span>
            </div>

            <div className="tek-stat-label">SAVINGS RATE</div>
            <h3>{savingsRate.toFixed(1)}%</h3>
            <div className="tek-stat-foot">
              SAVINGS PERFORMANCE
            </div>
          </div>
        </section>

        <section className="tek-analytics-chart-grid">
          <div className="tek-panel tek-analytics-main-chart">
            <div className="tek-section-heading">
              <div>
                <span className="tek-section-eyebrow">
                  CASH FLOW / 001
                </span>
                <h2>Income vs expenses</h2>
                <p>Monthly resource movement</p>
              </div>

              <span className="tek-chart-badge">{currency || "INR"}</span>
            </div>

            <div className="tek-chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={selectedData}>
                  <defs>
                    <linearGradient
                      id="analyticsIncomeGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#56e6df"
                        stopOpacity={0.35}
                      />
                      <stop
                        offset="95%"
                        stopColor="#56e6df"
                        stopOpacity={0}
                      />
                    </linearGradient>

                    <linearGradient
                      id="analyticsExpenseGradient"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop
                        offset="0%"
                        stopColor="#ff8585"
                        stopOpacity={0.25}
                      />
                      <stop
                        offset="95%"
                        stopColor="#ff8585"
                        stopOpacity={0}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid
                    stroke="#234044"
                    strokeDasharray="3 5"
                    vertical={false}
                  />

                  <XAxis
                    dataKey="month"
                    stroke="#78999c"
                    tickLine={false}
                    axisLine={false}
                  />

                  <YAxis
                    stroke="#78999c"
                    tickLine={false}
                    axisLine={false}
                    tickFormatter={formatCompact}
                    width={65}
                  />

                  <Tooltip
                    contentStyle={{
                      background: "#102326",
                      border: "1px solid #31565a",
                      borderRadius: "10px",
                      color: "#eaffff",
                    }}
                    formatter={(value) => formatCurrency(value)}
                  />

                  <Area
                    type="monotone"
                    dataKey="income"
                    name="Income"
                    stroke="#56e6df"
                    strokeWidth={3}
                    fill="url(#analyticsIncomeGradient)"
                  />

                  <Area
                    type="monotone"
                    dataKey="expenses"
                    name="Expenses"
                    stroke="#ff8585"
                    strokeWidth={3}
                    fill="url(#analyticsExpenseGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            <div className="tek-chart-legend">
              <span>
                <i className="income-dot" /> INCOME
              </span>
              <span>
                <i className="expense-dot" /> EXPENSES
              </span>
            </div>
          </div>

          <div className="tek-panel tek-analytics-category">
            <div className="tek-section-heading">
              <div>
                <span className="tek-section-eyebrow">
                  RESOURCE DISTRIBUTION / 002
                </span>
                <h2>Spending breakdown</h2>
                <p>Category allocation for selected period</p>
              </div>
            </div>

            <div className="tek-donut-container">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={95}
                    paddingAngle={4}
                    stroke="none"
                  >
                    {categoryData.map((item) => (
                      <Cell key={item.name} fill={item.color} />
                    ))}
                  </Pie>

                  <Tooltip
                    contentStyle={{
                      background: "#102326",
                      border: "1px solid #31565a",
                      borderRadius: "10px",
                      color: "#eaffff",
                    }}
                    formatter={(value) => formatCurrency(value)}
                  />
                </PieChart>
              </ResponsiveContainer>

              <div className="tek-donut-center">
                <span>TOTAL SPEND</span>
                <strong>
                  {formatCompact(selectedExpenses)}
                </strong>
              </div>
            </div>

            <div className="tek-category-legend">
              {categoryData.map((item) => (
                <div
                  className="tek-category-legend-row"
                  key={item.name}
                >
                  <span>
                    <i style={{ background: item.color }} />
                    {item.name}
                  </span>
                  <strong>{formatCurrency(item.value)}</strong>
                </div>
              ))}

              {categoryData.length === 0 && (
                <p>No expense categories recorded in this period.</p>
              )}
            </div>
          </div>
        </section>

        <section className="tek-panel tek-weekly-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">
                ACTIVITY TELEMETRY / 003
              </span>
              <h2>Weekly spending activity</h2>
              <p>Daily resource consumption monitor</p>
            </div>

            <span className="tek-chart-badge">
              <CalendarDays size={13} /> THIS WEEK
            </span>
          </div>

          <div className="tek-weekly-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>
                <CartesianGrid
                  stroke="#234044"
                  strokeDasharray="3 5"
                  vertical={false}
                />

                <XAxis
                  dataKey="day"
                  stroke="#78999c"
                  tickLine={false}
                  axisLine={false}
                />

                <YAxis
                  stroke="#78999c"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatCompact}
                  width={65}
                />

                <Tooltip
                  contentStyle={{
                    background: "#102326",
                    border: "1px solid #31565a",
                    borderRadius: "10px",
                    color: "#eaffff",
                  }}
                  formatter={(value) => formatCurrency(value)}
                />

                <Bar
                  dataKey="amount"
                  name="Spending"
                  fill="#56e6df"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="tek-analytics-insights">
          <div className="tek-insight-heading">
            <Zap size={18} />

            <div>
              <span className="tek-section-eyebrow">
                TEK INTELLIGENCE ENGINE
              </span>
              <h2>Financial insights</h2>
            </div>
          </div>

          <div className="tek-insight-grid">
            <article className="tek-insight-card">
              <span className="tek-insight-icon positive">
                <TrendingUp size={20} />
              </span>

              <div>
                <h3>
                  {selectedSavings >= 0
                    ? "Positive savings performance"
                    : "Spending exceeds income"}
                </h3>

                <p>
                  {selectedSavings >= 0
                    ? `Your selected period has a savings rate of ${savingsRate.toFixed(1)}%. Your income exceeds your expenses.`
                    : `Your expenses exceed your income by ${formatCurrency(Math.abs(selectedSavings))} during the selected period.`}
                </p>
              </div>
            </article>

            <article className="tek-insight-card">
              <span className="tek-insight-icon neutral">
                <PieIcon size={20} />
              </span>

              <div>
                <h3>Top spending category</h3>

                <p>
                  {topCategory
                    ? `${topCategory.name} is your largest spending category at ${formatCurrency(topCategory.value)}.`
                    : "No expense categories are available for this period yet."}
                </p>
              </div>
            </article>

            <article className="tek-insight-card">
              <span className="tek-insight-icon positive">
                <ShieldCheck size={20} />
              </span>

              <div>
                <h3>Resource protection</h3>

                <p>
                  You retained {formatCurrency(selectedSavings)} after
                  expenses during the selected period.
                </p>
              </div>
            </article>
          </div>
        </section>

        <footer className="tek-footer">
          <span>LIFELEDGER FINANCIAL SYSTEM</span>
          <span>TEK DATABASE • ANALYTICS ONLINE</span>
        </footer>
      </main>
    </div>
  );
}

export default Analytics;
