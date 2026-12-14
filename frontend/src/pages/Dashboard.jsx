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
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from "recharts";

import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import API from "../services/api";
import AppShell from "../components/AppShell";
import WalletHero3D from "../components/WalletHero3D";
import AffordabilitySimulatorModal from "../components/AffordabilitySimulatorModal";
import QuickAddTransactionModal from "../components/QuickAddTransactionModal";
import {
  FinancialHealthGauge,
  LifestyleFocusPanel,
} from "../components/LifestyleDashboardWidgets";
import {
  formatMonthLabel,
  getBudgetSpentForCurrentMonth,
  parseTransactionDate,
} from "../utils/budgetCategories";
import {
  formatLocalizedDate,
  formatRelativeDateLabel,
  translateCategory,
  translateLifestyleField,
  translatePersonaField,
} from "../utils/localeFormat";

const BENTO_BAR_COLORS = [
  "#ff5226",
  "#facc15",
  "#10d990",
  "#9b6dff",
  "#38bdf8",
  "#fb7185",
];

function Dashboard() {
  const navigate = useNavigate();
  const { t, locale } = useLanguage();

  const [cashFlowDays, setCashFlowDays] = useState(7);
  const [simOpen, setSimOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0); // 0 = current month, -1 = last month, etc.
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

  const cashFlowRangeOptions = useMemo(
    () => [
      { days: 7, label: t("dashboard.rangeDays7") },
      { days: 14, label: t("dashboard.rangeWeeks2") },
      { days: 30, label: t("dashboard.rangeDays30") },
    ],
    [t]
  );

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

  const localizedModeLabel = translateLifestyleField(
    lifestyleMode,
    "label",
    t,
    lifestyleConfig.label
  );
  const localizedArchetypeName = curatedProfile?.archetypeName
    ? translatePersonaField(
        curatedProfile.lifestyleMode || lifestyleMode,
        "name",
        t,
        curatedProfile.archetypeName
      )
    : "";
  const localizedHeroTitle = curatedProfile?.heroTitle
    ? translatePersonaField(
        curatedProfile.lifestyleMode || lifestyleMode,
        "heroTitle",
        t,
        curatedProfile.heroTitle
      )
    : translateLifestyleField(
        lifestyleMode,
        "dashboardHeroTitle",
        t,
        lifestyleConfig.dashboardHeroTitle
      );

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

  // BUDGET CALCULATIONS FOR SELECTED MONTH
  const budgetAlerts = useMemo(() => {
    return safeBudgets.map((budget) => {
      const spent = getBudgetSpentForCurrentMonth(
        budget,
        safeTransactions,
        selectedMonthDate
      );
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
  }, [safeBudgets, safeTransactions, selectedMonthDate]);

  // CORE DASHBOARD METRICS
  const dashboardData = useMemo(() => {
    const now = new Date();
    const targetYear = selectedMonthDate.getFullYear();
    const targetMonthIndex = selectedMonthDate.getMonth();

    const monthlyTransactions = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);
      return (
        date &&
        date.getFullYear() === targetYear &&
        date.getMonth() === targetMonthIndex
      );
    });

    const monthlyIncome = monthlyTransactions
      .filter((tx) => String(tx.type || "").toLowerCase() === "income")
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

    const monthlyExpenses = monthlyTransactions
      .filter((tx) => String(tx.type || "").toLowerCase() === "expense")
      .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

    // Cash flow spline series anchored to today (for current month) or end of selected month
    const anchorDate = isCurrentMonth
      ? now
      : new Date(targetYear, targetMonthIndex + 1, 0);

    const cashFlowSeries = [];
    for (let i = cashFlowDays - 1; i >= 0; i--) {
      const day = new Date(
        anchorDate.getFullYear(),
        anchorDate.getMonth(),
        anchorDate.getDate() - i
      );
      const dayTx = safeTransactions.filter((tx) => {
        const d = parseTransactionDate(tx.date);
        return (
          d &&
          d.getFullYear() === day.getFullYear() &&
          d.getMonth() === day.getMonth() &&
          d.getDate() === day.getDate()
        );
      });

      const income = dayTx
        .filter((tx) => String(tx.type || "").toLowerCase() === "income")
        .reduce((s, tx) => s + (Number(tx.amount) || 0), 0);
      const expense = dayTx
        .filter((tx) => String(tx.type || "").toLowerCase() === "expense")
        .reduce((s, tx) => s + (Number(tx.amount) || 0), 0);

      cashFlowSeries.push({
        day:
          cashFlowDays === 7
            ? formatLocalizedDate(day, locale, { weekday: "short" })
            : formatLocalizedDate(day, locale, { day: "2-digit", month: "short" }),
        income,
        expense,
      });
    }

    // Spending breakdown by category (for colorful bar chart)
    const categoryTotals = {};
    monthlyTransactions.forEach((tx) => {
      if (String(tx.type || "").toLowerCase() !== "expense") return;
      const cat = tx.category || "Other";
      categoryTotals[cat] = (categoryTotals[cat] || 0) + (Number(tx.amount) || 0);
    });

    const spending = Object.entries(categoryTotals)
      .map(([rawName, value], idx) => {
        const localizedCat = translateCategory(rawName, t);
        return {
          rawName,
          name: localizedCat.length > 10 ? `${localizedCat.slice(0, 9)}…` : localizedCat,
          fullName: localizedCat,
          value,
          color: BENTO_BAR_COLORS[idx % BENTO_BAR_COLORS.length],
        };
      })
      .sort((a, b) => b.value - a.value);

    // Fallback bar series if no monthly expense categories yet
    const fallbackCategories = ["Food", "Bills", "Travel", "Shopping"];
    const barChartData =
      spending.length > 0
        ? spending.slice(0, 5)
        : fallbackCategories.map((cat, idx) => {
            const localizedCat = translateCategory(cat, t);
            return {
              rawName: cat,
              name: localizedCat.length > 10 ? `${localizedCat.slice(0, 9)}…` : localizedCat,
              fullName: localizedCat,
              value: 0,
              color: BENTO_BAR_COLORS[idx],
            };
          });

    // Financial Health Score
    const netCashFlow = monthlyIncome - monthlyExpenses;
    const savingsRate =
      monthlyIncome > 0 ? (netCashFlow / monthlyIncome) * 100 : null;

    let financialInsight;
    if (monthlyIncome === 0 && monthlyExpenses === 0) {
      financialInsight = t("dashboard.insights.empty");
    } else if (monthlyIncome === 0) {
      financialInsight = t("dashboard.insights.noIncome", {
        spent: formatCurrency(monthlyExpenses),
      });
    } else if (netCashFlow < 0) {
      financialInsight = t("dashboard.insights.aboveIncome", {
        diff: formatCurrency(Math.abs(netCashFlow)),
      });
    } else if (savingsRate < 20) {
      financialInsight = t("dashboard.insights.under20", {
        rate: Math.round(savingsRate),
      });
    } else if (savingsRate < 40) {
      financialInsight = t("dashboard.insights.solid20To40", {
        rate: Math.round(savingsRate),
        saved: formatCurrency(netCashFlow),
      });
    } else {
      financialInsight = t("dashboard.insights.excellent40Plus", {
        rate: Math.round(savingsRate),
        saved: formatCurrency(netCashFlow),
      });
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
        ? t("dashboard.healthStatuses.addIncomeExpenses")
        : financialHealthScore >= 80
          ? t("dashboard.healthStatuses.excellentHealth")
          : financialHealthScore >= 60
            ? t("dashboard.healthStatuses.goodStanding")
            : financialHealthScore >= 40
              ? t("dashboard.healthStatuses.fairBalance")
              : t("dashboard.healthStatuses.needsAttention");

    // Recent transactions grouped by date
    const recentSorted = [...safeTransactions]
      .sort((a, b) => {
        const dA = parseTransactionDate(a.date)?.getTime() || 0;
        const dB = parseTransactionDate(b.date)?.getTime() || 0;
        return dB - dA;
      })
      .slice(0, 6);

    const groupedTransactions = [];
    recentSorted.forEach((tx) => {
      const label =
        formatRelativeDateLabel(tx.date, locale, t) || t("dashboard.recent");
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
  }, [
    safeTransactions,
    budgetAlerts,
    cashFlowDays,
    selectedMonthDate,
    isCurrentMonth,
    locale,
    t,
    formatCurrency,
  ]);

  // Persist current-month financial health snapshot when changed
  useEffect(() => {
    if (!isCurrentMonth || dashboardData.financialHealthScore === null) return;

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
    isCurrentMonth,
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
                <div className="bento-hero-top-row">
                  <span className="bento-card-label">
                    {localizedHeroTitle}
                  </span>

                  <div
                    className="ll-month-switcher"
                    role="group"
                    aria-label={t("dashboard.selectMonth")}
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
                </div>

                <div className="bento-hero-balance ll-tabular">
                  {formatCurrency(balance)}
                </div>

                <div className="bento-hero-summary">
                  <span>
                    {isCurrentMonth
                      ? t("dashboard.thisMonthPrefix")
                      : `${selectedMonthLabel}:`}{" "}
                    {t("dashboard.income")}{" "}
                    <strong className="income ll-tabular">
                      {formatCurrency(dashboardData.monthlyIncome)}
                    </strong>
                  </span>
                  <span className="bento-sep">·</span>
                  <span>
                    {t("dashboard.expenses")}{" "}
                    <strong className="expense ll-tabular">
                      {formatCurrency(dashboardData.monthlyExpenses)}
                    </strong>
                  </span>
                  {dashboardData.savingsRate !== null && (
                    <>
                      <span className="bento-sep">·</span>
                      <span>
                        {t("dashboard.savedShort")}{" "}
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
                    className="bento-accent-btn"
                    onClick={() => setQuickAddOpen(true)}
                  >
                    <Plus size={15} /> {t("dashboard.addTransaction")}
                  </button>
                  <button
                    type="button"
                    className="bento-sim-trigger-btn"
                    onClick={() => setSimOpen(true)}
                  >
                    <Calculator size={14} /> {t("dashboard.canIAffordThis")}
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
                  <h3>{t("dashboard.financialOverview")}</h3>
                </div>

                <div className="bento-card-controls">
                  <div
                    className="bento-range-tabs"
                    role="group"
                    aria-label={t("dashboard.cashFlowTimeframe")}
                  >
                    {cashFlowRangeOptions.map((option) => (
                      <button
                        key={option.days}
                        type="button"
                        className={cashFlowDays === option.days ? "active" : ""}
                        onClick={() => setCashFlowDays(option.days)}
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    className="bento-arrow-btn"
                    onClick={() => navigate("/analytics")}
                    aria-label={t("dashboard.openFullAnalytics")}
                    title={t("dashboard.viewDetailedAnalytics")}
                  >
                    <ArrowUpRight size={16} />
                  </button>
                </div>
              </div>

              <div className="bento-dual-charts">
                {/* Left: Smooth Multi-Line Trend */}
                <div className="bento-chart-slot">
                  <div className="bento-chart-caption">
                    <span>
                      {t("dashboard.cashFlowDays", { days: cashFlowDays })}
                    </span>
                    <div className="bento-inline-legend">
                      <span>
                        <i style={{ background: "#10d990" }} />{" "}
                        {t("dashboard.income")}
                      </span>
                      <span>
                        <i style={{ background: "#9b6dff" }} />{" "}
                        {t("dashboard.expenses")}
                      </span>
                    </div>
                  </div>

                  <div className="bento-chart-canvas">
                    <ResponsiveContainer width="100%" height="100%" debounce={50}>
                      <AreaChart
                        data={dashboardData.cashFlowSeries}
                        margin={{ top: 10, right: 8, left: -18, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#10d990" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#10d990" stopOpacity={0.0} />
                          </linearGradient>
                          <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#9b6dff" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#9b6dff" stopOpacity={0.0} />
                          </linearGradient>
                        </defs>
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
                        <Area
                          type="monotone"
                          dataKey="income"
                          name={t("dashboard.income")}
                          stroke="#10d990"
                          strokeWidth={2.8}
                          fillOpacity={1}
                          fill="url(#colorIncome)"
                        />
                        <Area
                          type="monotone"
                          dataKey="expense"
                          name={t("dashboard.expenses")}
                          stroke="#9b6dff"
                          strokeWidth={2.8}
                          fillOpacity={1}
                          fill="url(#colorExpense)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Right: Multi-Color Rounded Vertical Bar Chart */}
                <div className="bento-chart-slot">
                  <div className="bento-chart-caption">
                    <span>{t("dashboard.topSpendingCategories")}</span>
                    {dashboardData.savingsRate !== null && (
                      <span className="bento-mini-delta ll-tabular">
                        {t("dashboard.savedPctDelta", {
                          value: `${dashboardData.savingsRate >= 0 ? "+" : ""}${dashboardData.savingsRate.toFixed(1)}`,
                        })}
                      </span>
                    )}
                  </div>

                  <div className="bento-chart-canvas">
                    <ResponsiveContainer width="100%" height="100%" debounce={50}>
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
                            item?.payload?.fullName || t("dashboard.spentLabel"),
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
                              key={entry.rawName || idx}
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
              <h3>{t("dashboard.recentTransactions")}</h3>
              <button
                type="button"
                className="bento-arrow-btn"
                onClick={() => navigate("/transactions")}
                aria-label={t("dashboard.viewAllTransactions")}
                title={t("dashboard.openAllTransactions")}
              >
                <ArrowUpRight size={16} />
              </button>
            </div>

            {dashboardData.recentCount === 0 ? (
              <div className="bento-empty-state">
                <Receipt size={28} />
                <strong>{t("dashboard.noTransactionsYet")}</strong>
                <p>{t("dashboard.noTransactionsHint")}</p>
                <button
                  type="button"
                  className="bento-accent-btn"
                  onClick={() => navigate("/transactions")}
                >
                  <Plus size={15} /> {t("dashboard.addTransaction")}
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
                              <strong>{item.title || t("dashboard.untitled")}</strong>
                              <span>
                                {translateCategory(item.category || "Other", t)}
                              </span>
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
                  {localizedArchetypeName
                    ? t("dashboard.archetypeHub", { name: localizedArchetypeName })
                    : t("dashboard.lifestyleHubInsights", {
                        name: localizedModeLabel,
                      })}
                </h3>
              </div>
              <div className="bento-card-controls">
                <button
                  type="button"
                  className="bento-arrow-btn"
                  onClick={() => navigate("/goals")}
                  aria-label={t("dashboard.openGoals")}
                  title={t("dashboard.viewGoalsBudgets")}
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
                      <strong>{t("dashboard.monthlyInsight")}</strong>
                      <small>
                        {t("dashboard.summarySubtitle", {
                          name: localizedArchetypeName || localizedModeLabel,
                        })}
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
                        {topGoal ? topGoal.name : t("dashboard.savingsGoals")}
                      </strong>
                      <small>
                        {topGoal
                          ? t("dashboard.pctCompleted", {
                              percent: Math.round(topGoalPct),
                            })
                          : t("dashboard.planATarget")}
                      </small>
                    </div>
                  </div>

                  {topGoal ? (
                    <>
                      <p className="ll-tabular">
                        {t("dashboard.goalSavedProgress", {
                          saved: formatCurrency(topGoal.saved),
                          target: formatCurrency(topGoal.target),
                        })}
                        {topGoal.deadline
                          ? t("dashboard.goalDueSuffix", {
                              date:
                                formatLocalizedDate(topGoal.deadline, locale) ||
                                topGoal.deadline,
                            })
                          : ""}
                        .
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
                        ? t("dashboard.topExpenseHint", {
                            category: dashboardData.topSpendingCategory.fullName,
                            amount: formatCurrency(
                              dashboardData.topSpendingCategory.value
                            ),
                          })
                        : t("dashboard.firstGoalHint")}
                    </p>
                  )}
                </article>
              </div>
            </div>
          </section>

          {/* 4. BOTTOM RIGHT: FINANCIAL HEALTH SEMICIRCLE GAUGE */}
          <section className="bento-card bento-health-card bento-3d-card bento-stagger-5">
            <div className="bento-card-header">
              <h3>{t("dashboard.financialHealth")}</h3>
              <button
                type="button"
                className="bento-arrow-btn"
                onClick={() => navigate("/analytics")}
                aria-label={t("dashboard.viewHealthAnalytics")}
                title={t("dashboard.viewScoreBreakdown")}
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

      <QuickAddTransactionModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
      />
    </AppShell>
  );
}

export default Dashboard;
