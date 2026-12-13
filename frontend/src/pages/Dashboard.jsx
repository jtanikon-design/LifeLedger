import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowUpRight,
  TrendingUp,
  Receipt,
  Sparkles,
  Target,
  Plus,
  Calculator,
} from "lucide-react";

import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";

import { useFinance } from "../context/FinanceContext";
import API from "../services/api";
import AppShell from "../components/AppShell";
import WalletHero3D from "../components/WalletHero3D";
import AffordabilitySimulatorModal from "../components/AffordabilitySimulatorModal";
import {
  FinancialHealthGauge,
  LifestyleFocusPanel,
} from "../components/LifestyleDashboardWidgets";
import {
  getBudgetSpentForCurrentMonth,
  parseTransactionDate,
} from "../utils/budgetCategories";

const BENTO_BAR_COLORS = [
  "#ff5226",
  "#facc15",
  "#10d990",
  "#9b6dff",
  "#38bdf8",
  "#fb7185",
];

const cashFlowRangeOptions = [7, 14, 30];

function formatDateGroupLabel(dateStr) {
  const parsed = parseTransactionDate(dateStr);
  if (!parsed) return "Recent";

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(parsed);
  target.setHours(0, 0, 0, 0);
  const diffDays = Math.round((today - target) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";

  return parsed.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function Dashboard() {
  const navigate = useNavigate();

  const [cashFlowDays, setCashFlowDays] = useState(7);
  const [simOpen, setSimOpen] = useState(false);
  const lastSavedScoreRef = useRef("");

  const {
    transactions,
    budgets,
    goals,
    balance = 0,
    formatCurrency,
    lifestyleMode,
    lifestyleConfig,
    curatedProfile,
  } = useFinance();

  const safeTransactions = useMemo(
    () => (Array.isArray(transactions) ? transactions : []),
    [transactions]
  );

  const safeBudgets = useMemo(
    () => (Array.isArray(budgets) ? budgets : []),
    [budgets]
  );

  const safeGoals = useMemo(
    () => (Array.isArray(goals) ? goals : []),
    [goals]
  );

  // BUDGET CALCULATIONS
  const budgetAlerts = useMemo(() => {
    return safeBudgets.map((budget) => {
      const spent = getBudgetSpentForCurrentMonth(budget, safeTransactions);
      const limit = Number(budget.limit) || 0;
      const percentage = limit > 0 ? (spent / limit) * 100 : 0;

      let status = "safe";
      if (percentage > 100) status = "danger";
      else if (percentage >= 80) status = "warning";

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

  // CORE DASHBOARD METRICS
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
      .filter((t) => String(t.type || "").toLowerCase() === "income")
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    const monthlyExpenses = monthlyTransactions
      .filter((t) => String(t.type || "").toLowerCase() === "expense")
      .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

    // Cash flow spline series
    const cashFlowSeries = [];
    for (let i = cashFlowDays - 1; i >= 0; i--) {
      const day = new Date(currentYear, currentMonthIndex, now.getDate() - i);
      const dayTx = safeTransactions.filter((t) => {
        const d = parseTransactionDate(t.date);
        return (
          d &&
          d.getFullYear() === day.getFullYear() &&
          d.getMonth() === day.getMonth() &&
          d.getDate() === day.getDate()
        );
      });

      const income = dayTx
        .filter((t) => String(t.type || "").toLowerCase() === "income")
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);
      const expense = dayTx
        .filter((t) => String(t.type || "").toLowerCase() === "expense")
        .reduce((s, t) => s + (Number(t.amount) || 0), 0);

      cashFlowSeries.push({
        day:
          cashFlowDays === 7
            ? day.toLocaleDateString("en-IN", { weekday: "short" })
            : day.toLocaleDateString("en-IN", { day: "2-digit", month: "short" }),
        income,
        expense,
      });
    }

    // Spending breakdown by category (for colorful bar chart)
    const categoryTotals = {};
    monthlyTransactions.forEach((t) => {
      if (String(t.type || "").toLowerCase() !== "expense") return;
      const cat = t.category || "Other";
      categoryTotals[cat] = (categoryTotals[cat] || 0) + (Number(t.amount) || 0);
    });

    const spending = Object.entries(categoryTotals)
      .map(([name, value], idx) => ({
        name: name.length > 10 ? `${name.slice(0, 9)}…` : name,
        fullName: name,
        value,
        color: BENTO_BAR_COLORS[idx % BENTO_BAR_COLORS.length],
      }))
      .sort((a, b) => b.value - a.value);

    // Fallback 6-month bar series if no monthly expense categories yet
    const barChartData =
      spending.length > 0
        ? spending.slice(0, 5)
        : [
            { name: "Food", fullName: "Food", value: 0, color: BENTO_BAR_COLORS[0] },
            { name: "Bills", fullName: "Bills", value: 0, color: BENTO_BAR_COLORS[1] },
            { name: "Travel", fullName: "Travel", value: 0, color: BENTO_BAR_COLORS[2] },
            { name: "Shop", fullName: "Shopping", value: 0, color: BENTO_BAR_COLORS[3] },
          ];

    // Financial Health Score
    const netCashFlow = monthlyIncome - monthlyExpenses;
    const savingsRate =
      monthlyIncome > 0 ? (netCashFlow / monthlyIncome) * 100 : null;

    let financialInsight;
    if (monthlyIncome === 0 && monthlyExpenses === 0) {
      financialInsight =
        "Add your first income or expense to unlock live cash-flow insights and your monthly health score.";
    } else if (monthlyIncome === 0) {
      financialInsight =
        "You have expenses recorded this month without any income yet. Log your income to calculate your savings rate.";
    } else if (netCashFlow < 0) {
      financialInsight =
        "Your monthly expenses are currently above your income. Review your top spending categories to rebalance.";
    } else if (savingsRate < 20) {
      financialInsight =
        "You're saving under 20% this month. Trimming one non-essential category can boost your monthly cushion.";
    } else if (savingsRate < 40) {
      financialInsight =
        "Solid pace — you're setting aside a healthy share of your income this month.";
    } else {
      financialInsight =
        "Excellent discipline — you're saving over 40% of your monthly income.";
    }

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

    const cashFlowScore = monthlyIncome <= 0 ? 0 : netCashFlow >= 0 ? 25 : 0;

    const scoredBudgets = budgetAlerts.filter((b) => b.limit > 0);
    const budgetScore =
      scoredBudgets.length === 0
        ? 0
        : Math.round(
            scoredBudgets.reduce((total, b) => {
              const p = b.percentage;
              let s;
              if (p <= 80) s = 25;
              else if (p <= 100) s = 25 - ((p - 80) / 20) * 10;
              else if (p <= 120) s = 15 - ((p - 100) / 20) * 15;
              else s = 0;
              return total + s;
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
      ? savingsScore + cashFlowScore + budgetScore + spendingDisciplineScore
      : null;

    const financialHealthStatus =
      financialHealthScore === null
        ? "Add income & expenses"
        : financialHealthScore >= 80
          ? "Excellent health"
          : financialHealthScore >= 60
            ? "Good standing"
            : financialHealthScore >= 40
              ? "Fair balance"
              : "Needs attention";

    // Recent transactions grouped by date (for screenshot-style grouped cards)
    const recentSorted = [...safeTransactions]
      .sort((a, b) => {
        const dA = parseTransactionDate(a.date)?.getTime() || 0;
        const dB = parseTransactionDate(b.date)?.getTime() || 0;
        return dB - dA;
      })
      .slice(0, 6);

    const groupedTransactions = [];
    recentSorted.forEach((tx) => {
      const label = formatDateGroupLabel(tx.date);
      let group = groupedTransactions.find((g) => g.label === label);
      if (!group) {
        group = { label, items: [] };
        groupedTransactions.push(group);
      }
      group.items.push(tx);
    });

    const topSpendingCategory = spending[0] || null;

    return {
      monthlyIncome,
      monthlyExpenses,
      netCashFlow,
      savingsRate,
      cashFlowSeries,
      spending,
      barChartData,
      topSpendingCategory,
      financialInsight,
      financialHealthScore,
      financialHealthStatus,
      savingsScore,
      cashFlowScore,
      budgetScore,
      spendingDisciplineScore,
      groupedTransactions,
      recentCount: recentSorted.length,
    };
  }, [safeTransactions, budgetAlerts, cashFlowDays]);

  // Persist monthly financial health snapshot when changed
  useEffect(() => {
    if (dashboardData.financialHealthScore === null) return;

    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
      2,
      "0"
    )}`;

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

    const sig = JSON.stringify(scoreData);
    if (lastSavedScoreRef.current === sig) return;
    lastSavedScoreRef.current = sig;

    API.post("/financial-health", scoreData).catch((err) => {
      lastSavedScoreRef.current = "";
      console.error("Unable to save financial health score:", err);
    });
  }, [
    dashboardData.financialHealthScore,
    dashboardData.savingsScore,
    dashboardData.cashFlowScore,
    dashboardData.budgetScore,
    dashboardData.spendingDisciplineScore,
    dashboardData.monthlyIncome,
    dashboardData.monthlyExpenses,
    dashboardData.savingsRate,
  ]);

  const topGoal = safeGoals[0] || null;
  const topGoalPct =
    topGoal && Number(topGoal.target) > 0
      ? Math.min(100, (Number(topGoal.saved) / Number(topGoal.target)) * 100)
      : 0;

  return (
    <AppShell activePage="Overview" hidePageHeader>
      <div className="bento-dashboard-grid">
        {/* TOP + MIDDLE SECTION: LEFT STACK (Balance Hero + Dual Overview) & RIGHT STACK (Recent Transactions) */}
        <div className="bento-upper-grid">
          <div className="bento-left-stack">
            {/* 1. TOTAL BALANCE HERO CARD */}
            <section className="bento-card bento-hero-card bento-3d-card bento-stagger-1">
              <div className="bento-hero-copy">
                <span className="bento-card-label">
                  {curatedProfile?.heroTitle || lifestyleConfig.dashboardHeroTitle}
                </span>

                <div className="bento-hero-balance ll-tabular">
                  {formatCurrency(balance)}
                </div>

                <div className="bento-hero-summary">
                  <span>
                    Income{" "}
                    <strong className="income ll-tabular">
                      {formatCurrency(dashboardData.monthlyIncome)}
                    </strong>
                  </span>
                  <span className="bento-sep">·</span>
                  <span>
                    Expenses{" "}
                    <strong className="expense ll-tabular">
                      {formatCurrency(dashboardData.monthlyExpenses)}
                    </strong>
                  </span>
                  {dashboardData.savingsRate !== null && (
                    <>
                      <span className="bento-sep">·</span>
                      <span>
                        Saved{" "}
                        <strong className="ll-tabular">
                          {dashboardData.savingsRate.toFixed(0)}%
                        </strong>
                      </span>
                    </>
                  )}
                </div>

                <div className="bento-hero-actions">
                  <button
                    type="button"
                    className="bento-sim-trigger-btn"
                    onClick={() => setSimOpen(true)}
                  >
                    <Calculator size={14} /> Can I afford this?
                  </button>
                </div>
              </div>

              <WalletHero3D
                accentColor={
                  curatedProfile?.accentColor || lifestyleConfig.accentColor
                }
              />
            </section>

            {/* 2. FINANCIAL OVERVIEW DUAL-CHART CARD */}
            <section className="bento-card bento-overview-card bento-3d-card bento-stagger-2">
              <div className="bento-card-header">
                <div>
                  <h3>Financial overview</h3>
                </div>

                <div className="bento-card-controls">
                  <div className="bento-range-tabs" role="group" aria-label="Timeframe">
                    {cashFlowRangeOptions.map((days) => (
                      <button
                        key={days}
                        type="button"
                        className={cashFlowDays === days ? "active" : ""}
                        onClick={() => setCashFlowDays(days)}
                      >
                        {days}D
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="bento-arrow-btn"
                    onClick={() => navigate("/analytics")}
                    aria-label="Open full analytics"
                    title="View detailed analytics"
                  >
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              </div>

              <div className="bento-dual-charts">
                {/* Left: Smooth Multi-Line Trend */}
                <div className="bento-chart-slot">
                  <div className="bento-chart-caption">
                    <span>Cash flow ({cashFlowDays} days)</span>
                    <div className="bento-inline-legend">
                      <span>
                        <i style={{ background: "#10d990" }} /> Income
                      </span>
                      <span>
                        <i style={{ background: "#9b6dff" }} /> Expenses
                      </span>
                    </div>
                  </div>

                  <div className="bento-chart-canvas">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart
                        data={dashboardData.cashFlowSeries}
                        margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                      >
                        <CartesianGrid
                          stroke="rgba(255,255,255,0.06)"
                          strokeDasharray="3 4"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="day"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#71717a", fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#71717a", fontSize: 11 }}
                          width={42}
                        />
                        <Tooltip
                          formatter={(val) => formatCurrency(val)}
                          contentStyle={{
                            background: "#18181c",
                            border: "1px solid rgba(255,255,255,0.12)",
                            borderRadius: 12,
                            color: "#f4f4f5",
                            fontSize: 13,
                          }}
                        />
                        <Line
                          type="monotone"
                          dataKey="income"
                          name="Income"
                          stroke="#10d990"
                          strokeWidth={2.6}
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                        <Line
                          type="monotone"
                          dataKey="expense"
                          name="Expenses"
                          stroke="#9b6dff"
                          strokeWidth={2.6}
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Right: Multi-Color Rounded Vertical Bar Chart */}
                <div className="bento-chart-slot">
                  <div className="bento-chart-caption">
                    <span>Top spending categories</span>
                    {dashboardData.savingsRate !== null && (
                      <span className="bento-mini-delta ll-tabular">
                        {dashboardData.savingsRate >= 0 ? "+" : ""}
                        {dashboardData.savingsRate.toFixed(1)}% saved
                      </span>
                    )}
                  </div>

                  <div className="bento-chart-canvas">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={dashboardData.barChartData}
                        margin={{ top: 10, right: 6, left: -18, bottom: 0 }}
                        barCategoryGap="24%"
                      >
                        <CartesianGrid
                          stroke="rgba(255,255,255,0.06)"
                          strokeDasharray="3 4"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="name"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#71717a", fontSize: 11 }}
                        />
                        <YAxis
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#71717a", fontSize: 11 }}
                          width={42}
                        />
                        <Tooltip
                          formatter={(val, _name, item) => [
                            formatCurrency(val),
                            item?.payload?.fullName || "Spent",
                          ]}
                          cursor={{ fill: "rgba(255,255,255,0.04)" }}
                          contentStyle={{
                            background: "#18181c",
                            border: "1px solid rgba(255,255,255,0.12)",
                            borderRadius: 12,
                            color: "#f4f4f5",
                            fontSize: 13,
                          }}
                        />
                        <Bar dataKey="value" radius={[8, 8, 8, 8]} maxBarSize={32}>
                          {dashboardData.barChartData.map((entry, idx) => (
                            <Cell
                              key={entry.fullName || idx}
                              fill={entry.value > 0 ? entry.color : "#232329"}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>
            </section>
          </div>

          {/* 3. RIGHT COLUMN: RECENT TRANSACTIONS (DATE-GROUPED) */}
          <section className="bento-card bento-transactions-card bento-3d-card bento-stagger-3">
            <div className="bento-card-header">
              <h3>Recent transactions</h3>
              <button
                type="button"
                className="bento-arrow-btn"
                onClick={() => navigate("/transactions")}
                aria-label="View all transactions"
                title="Open all transactions"
              >
                <ArrowUpRight size={16} />
              </button>
            </div>

            {dashboardData.recentCount === 0 ? (
              <div className="bento-empty-state">
                <Receipt size={28} />
                <strong>No transactions yet</strong>
                <p>Record your first income or expense to see live activity here.</p>
                <button
                  type="button"
                  className="bento-accent-btn"
                  onClick={() => navigate("/transactions")}
                >
                  <Plus size={15} /> Add transaction
                </button>
              </div>
            ) : (
              <div className="bento-tx-groups">
                {dashboardData.groupedTransactions.map((group) => (
                  <div key={group.label} className="bento-tx-group">
                    <span className="bento-tx-date-label">{group.label}</span>

                    <div className="bento-tx-group-list">
                      {group.items.map((item, idx) => {
                        const isIncome =
                          String(item.type || "").toLowerCase() === "income";
                        const badgeColor = isIncome
                          ? "#10d990"
                          : BENTO_BAR_COLORS[idx % BENTO_BAR_COLORS.length];

                        return (
                          <div key={item.id} className="bento-tx-row">
                            <span
                              className="bento-tx-avatar"
                              style={{
                                background: `${badgeColor}20`,
                                color: badgeColor,
                              }}
                            >
                              {isIncome ? (
                                <TrendingUp size={16} />
                              ) : (
                                <Receipt size={16} />
                              )}
                            </span>

                            <div className="bento-tx-info">
                              <strong>{item.title || "Untitled"}</strong>
                              <span>{item.category || "Other"}</span>
                            </div>

                            <div className="bento-tx-amount-col">
                              <strong
                                className={`ll-tabular ${
                                  isIncome ? "income" : "expense"
                                }`}
                              >
                                {isIncome ? "+ " : "- "}
                                {formatCurrency(item.amount)}
                              </strong>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* BOTTOM ROW: LIFESTYLE HUB & INSIGHTS FEED (LEFT) + FINANCIAL HEALTH GAUGE (RIGHT) */}
        <div className="bento-lower-grid">
          <section className="bento-card bento-feed-card bento-3d-card bento-stagger-4">
            <div className="bento-card-header">
              <div>
                <h3>
                  {curatedProfile?.archetypeName
                    ? `${curatedProfile.archetypeName} hub`
                    : `${lifestyleConfig.label} hub & insights`}
                </h3>
              </div>
              <div className="bento-card-controls">
                <button
                  type="button"
                  className="bento-small-pill-btn"
                  onClick={() => navigate("/onboarding")}
                >
                  {curatedProfile ? "Retake quiz" : "Personalize"}
                </button>
                <button
                  type="button"
                  className="bento-arrow-btn"
                  onClick={() => navigate("/goals")}
                  aria-label="Open goals"
                  title="View goals & budgets"
                >
                  <ArrowUpRight size={16} />
                </button>
              </div>
            </div>

            <div className="bento-feed-columns">
              {/* Left Nested Panel: Dynamically Curated by ML Profile */}
              <LifestyleFocusPanel
                lifestyleMode={lifestyleMode}
                dashboardData={dashboardData}
                budgetAlerts={budgetAlerts}
              />

              {/* Right Nested Feed: Clear, Readable Insights & Goal Progress */}
              <div className="bento-insights-stack">
                <article className="bento-feed-item">
                  <div className="bento-feed-item-top">
                    <span className="bento-feed-icon accent">
                      <Sparkles size={15} />
                    </span>
                    <div>
                      <strong>Monthly insight</strong>
                      <small>
                        {curatedProfile?.archetypeName || lifestyleConfig.label} summary
                      </small>
                    </div>
                  </div>
                  <p>{dashboardData.financialInsight}</p>
                </article>

                <article className="bento-feed-item">
                  <div className="bento-feed-item-top">
                    <span className="bento-feed-icon violet">
                      <Target size={15} />
                    </span>
                    <div>
                      <strong>
                        {topGoal ? topGoal.name : "Savings goals"}
                      </strong>
                      <small>
                        {topGoal
                          ? `${Math.round(topGoalPct)}% completed`
                          : "Plan a target"}
                      </small>
                    </div>
                  </div>

                  {topGoal ? (
                    <>
                      <p className="ll-tabular">
                        {formatCurrency(topGoal.saved)} saved out of{" "}
                        {formatCurrency(topGoal.target)} target
                        {topGoal.deadline ? ` · Due ${topGoal.deadline}` : ""}.
                      </p>
                      <div className="bento-bar-track">
                        <div
                          className="bento-bar-fill"
                          style={{
                            width: `${topGoalPct}%`,
                            background: "#9b6dff",
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <p>
                      {dashboardData.topSpendingCategory
                        ? `Your highest expense category this month is ${dashboardData.topSpendingCategory.fullName} (${formatCurrency(
                            dashboardData.topSpendingCategory.value
                          )}).`
                        : "Set your first savings goal to track progress right from your dashboard."}
                    </p>
                  )}
                </article>
              </div>
            </div>
          </section>

          {/* 4. BOTTOM RIGHT: FINANCIAL HEALTH SEMICIRCLE GAUGE */}
          <section className="bento-card bento-health-card bento-3d-card bento-stagger-5">
            <div className="bento-card-header">
              <h3>Financial health</h3>
              <button
                type="button"
                className="bento-arrow-btn"
                onClick={() => navigate("/analytics")}
                aria-label="View financial health analytics"
                title="View detailed score breakdown"
              >
                <ArrowUpRight size={16} />
              </button>
            </div>

            <FinancialHealthGauge
              score={dashboardData.financialHealthScore}
              status={dashboardData.financialHealthStatus}
            />
          </section>
        </div>
      </div>

      <AffordabilitySimulatorModal
        open={simOpen}
        onClose={() => setSimOpen(false)}
      />
    </AppShell>
  );
}

export default Dashboard;
