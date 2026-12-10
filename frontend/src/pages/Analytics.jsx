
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
    budgets = [],
    formatCurrency,
    currency,
  } = useFinance();

  const safeTransactions = Array.isArray(transactions)
    ? transactions
    : [];

  const safeBudgets = Array.isArray(budgets) ? budgets : [];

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

  const forecastData = useMemo(() => {
    const now = new Date();

    const currentMonthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const nextMonthStart = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      1
    );

    const daysElapsed = now.getDate();

    const daysInMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0
    ).getDate();

    let currentIncome = 0;
    let currentExpenses = 0;
    let currentTransactionCount = 0;

    safeTransactions.forEach((transaction) => {
      const date = parseTransactionDate(transaction.date);

      if (!date || date < currentMonthStart || date >= nextMonthStart) {
        return;
      }

      const amount = Number(transaction.amount) || 0;
      const type = String(transaction.type || "").toLowerCase();

      if (type === "income") {
        currentIncome += amount;
        currentTransactionCount++;
      }

      if (type === "expense") {
        currentExpenses += amount;
        currentTransactionCount++;
      }
    });

    const projectedIncome =
      daysElapsed > 0
        ? (currentIncome / daysElapsed) * daysInMonth
        : 0;

    const projectedExpenses =
      daysElapsed > 0
        ? (currentExpenses / daysElapsed) * daysInMonth
        : 0;

    const projectedSavings = projectedIncome - projectedExpenses;

    const previousMonths = [];

    for (let i = 3; i >= 1; i--) {
      const monthStart = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      const monthEnd = new Date(
        now.getFullYear(),
        now.getMonth() - i + 1,
        1
      );

      let income = 0;
      let expenses = 0;
      let transactionCount = 0;

      safeTransactions.forEach((transaction) => {
        const date = parseTransactionDate(transaction.date);

        if (!date || date < monthStart || date >= monthEnd) {
          return;
        }

        const amount = Number(transaction.amount) || 0;
        const type = String(transaction.type || "").toLowerCase();

        if (type === "income") {
          income += amount;
          transactionCount++;
        }

        if (type === "expense") {
          expenses += amount;
          transactionCount++;
        }
      });

      previousMonths.push({
        income,
        expenses,
        transactionCount,
      });
    }

    const totalPreviousIncome = previousMonths.reduce(
      (sum, month) => sum + month.income,
      0
    );

    const totalPreviousExpenses = previousMonths.reduce(
      (sum, month) => sum + month.expenses,
      0
    );

    const recordedMonths = previousMonths.filter(
      (month) => month.transactionCount > 0
    ).length;

    const nextMonthIncome = totalPreviousIncome / 3;
    const nextMonthExpenses = totalPreviousExpenses / 3;

    const confidenceScore = Math.min(
      90,
      20 + recordedMonths * 15 + Math.min(currentTransactionCount, 10) * 3
    );

    const confidenceLabel =
      confidenceScore >= 70
        ? "GOOD DATA COVERAGE"
        : confidenceScore >= 45
          ? "MODERATE DATA COVERAGE"
          : "LIMITED DATA COVERAGE";

    const earlierMonths = previousMonths.slice(0, 2);
    const latestMonth = previousMonths[2];

    const earlierAverageExpenses =
      earlierMonths.reduce((sum, month) => sum + month.expenses, 0) / 2;

    let spendingTrendPercent = null;
    let spendingTrendLabel = "NOT ENOUGH HISTORY";

    if (
      latestMonth.transactionCount > 0 &&
      earlierMonths.some((month) => month.transactionCount > 0) &&
      earlierAverageExpenses > 0
    ) {
      spendingTrendPercent =
        ((latestMonth.expenses - earlierAverageExpenses) /
          earlierAverageExpenses) *
        100;

      if (spendingTrendPercent > 5) {
        spendingTrendLabel = "SPENDING INCREASING";
      } else if (spendingTrendPercent < -5) {
        spendingTrendLabel = "SPENDING DECREASING";
      } else {
        spendingTrendLabel = "SPENDING STABLE";
      }
    }

    let riskLabel = "INSUFFICIENT DATA";
    let riskMessage =
      "Record income and expenses to assess projected financial risk.";

    if (projectedIncome > 0 || projectedExpenses > 0) {
      if (projectedSavings < 0) {
        riskLabel = "HIGH FINANCIAL RISK";
        riskMessage = "Projected expenses are higher than projected income.";
      } else if (
        projectedIncome > 0 &&
        projectedExpenses / projectedIncome >= 0.8
      ) {
        riskLabel = "ELEVATED SPENDING";
        riskMessage =
          "Projected expenses consume at least 80% of projected income.";
      } else {
        riskLabel = "BALANCED OUTLOOK";
        riskMessage =
          "Projected income currently exceeds projected expenses with room remaining.";
      }
    }

    return {
      projectedIncome,
      projectedExpenses,
      projectedSavings,
      nextMonthIncome,
      nextMonthExpenses,
      nextMonthSavings: nextMonthIncome - nextMonthExpenses,
      recordedMonths,
      currentTransactionCount,
      confidenceScore,
      confidenceLabel,
      spendingTrendPercent,
      spendingTrendLabel,
      riskLabel,
      riskMessage,
      hasCurrentMonthData: currentIncome > 0 || currentExpenses > 0,
      hasForecastHistory: recordedMonths > 0,
    };
  }, [safeTransactions]);

  const forecastChartData = [
    {
      month: "THIS MONTH",
      income: forecastData.projectedIncome,
      expenses: forecastData.projectedExpenses,
    },
    {
      month: "NEXT MONTH",
      income: forecastData.nextMonthIncome,
      expenses: forecastData.nextMonthExpenses,
    },
  ];

  // TEK Predictive Spending Intelligence
  const predictiveSpending = useMemo(() => {
    const now = new Date();

    const currentMonthStart = new Date(
      now.getFullYear(),
      now.getMonth(),
      1
    );

    const nextMonthStart = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      1
    );

    const daysElapsed = now.getDate();

    const daysInMonth = new Date(
      now.getFullYear(),
      now.getMonth() + 1,
      0
    ).getDate();

    const currentExpenses = safeTransactions.filter((transaction) => {
      const date = parseTransactionDate(transaction.date);

      return (
        date &&
        date >= currentMonthStart &&
        date < nextMonthStart &&
        String(transaction.type || "").toLowerCase() === "expense"
      );
    });

    const categorySpending = {};

    currentExpenses.forEach((transaction) => {
      const category = String(
        transaction.category || "Uncategorized"
      ).trim().toLowerCase();

      categorySpending[category] =
        (categorySpending[category] || 0) +
        (Number(transaction.amount) || 0);
    });

    const totalSpent = currentExpenses.reduce(
      (sum, transaction) =>
        sum + (Number(transaction.amount) || 0),
      0
    );

    const projectedTotal =
      daysElapsed > 0
        ? (totalSpent / daysElapsed) * daysInMonth
        : 0;

    const remainingEstimate = Math.max(
      0,
      projectedTotal - totalSpent
    );

    const budgetPredictions = safeBudgets
      .map((budget) => {
        const category = String(
          budget.category || budget.name || ""
        ).trim();

        const normalizedCategory = category.toLowerCase();
        const limit = Number(budget.limit) || 0;

        if (!category || limit <= 0) return null;

        const isOverall = normalizedCategory === "overall";

        const spent = isOverall
          ? totalSpent
          : categorySpending[normalizedCategory] || 0;

        const projected =
          daysElapsed > 0
            ? (spent / daysElapsed) * daysInMonth
            : 0;

        const usage = (spent / limit) * 100;
        const projectedUsage = (projected / limit) * 100;

        let status = "ON TRACK";

        if (spent >= limit) {
          status = "LIMIT EXCEEDED";
        } else if (projected > limit) {
          status = "BREACH PREDICTED";
        } else if (projectedUsage >= 90) {
          status = "APPROACHING LIMIT";
        }

        return {
          id: budget.id || category,
          category,
          limit,
          spent,
          projected,
          remaining: Math.max(0, limit - spent),
          usage,
          projectedUsage,
          status,
          isOverall,
        };
      })
      .filter(Boolean)
      .sort((a, b) => b.projectedUsage - a.projectedUsage);

    // Compare current projected category spending with prior months.
    const unusualSpending = [];

    const expenseCategories = [
      ...new Set(
        currentExpenses.map((transaction) =>
          String(
            transaction.category || "Uncategorized"
          ).trim()
        )
      ),
    ];

    expenseCategories.forEach((category) => {
      const normalizedCategory = category.toLowerCase();

      const currentSpent =
        categorySpending[normalizedCategory] || 0;

      const previousMonths = [];

      for (let i = 3; i >= 1; i--) {
        const monthStart = new Date(
          now.getFullYear(),
          now.getMonth() - i,
          1
        );

        const monthEnd = new Date(
          now.getFullYear(),
          now.getMonth() - i + 1,
          1
        );

        const monthSpent = safeTransactions
          .filter((transaction) => {
            const date = parseTransactionDate(transaction.date);

            return (
              date &&
              date >= monthStart &&
              date < monthEnd &&
              String(transaction.type || "").toLowerCase() ===
                "expense" &&
              String(
                transaction.category || "Uncategorized"
              ).trim().toLowerCase() === normalizedCategory
            );
          })
          .reduce(
            (sum, transaction) =>
              sum + (Number(transaction.amount) || 0),
            0
          );

        previousMonths.push(monthSpent);
      }

      const monthsWithRecords = previousMonths.filter(
        (amount) => amount > 0
      ).length;

      if (monthsWithRecords < 2) return;

      const historicalAverage =
        previousMonths.reduce((sum, amount) => sum + amount, 0) / 3;

      if (historicalAverage <= 0) return;

      const projected =
        daysElapsed > 0
          ? (currentSpent / daysElapsed) * daysInMonth
          : 0;

      const increase =
        ((projected - historicalAverage) / historicalAverage) * 100;

      if (increase >= 30) {
        unusualSpending.push({
          category,
          increase,
          projected,
          historicalAverage,
        });
      }
    });

    const warnings = budgetPredictions.filter(
      (budget) =>
        budget.status === "LIMIT EXCEEDED" ||
        budget.status === "BREACH PREDICTED" ||
        budget.status === "APPROACHING LIMIT"
    );

    let recommendation =
      "Your tracked budgets are currently within their projected limits. Keep monitoring your spending.";

    if (warnings.length > 0) {
      const highestRisk = warnings.reduce((highest, current) => {
        const riskRank = {
          "LIMIT EXCEEDED": 3,
          "BREACH PREDICTED": 2,
          "APPROACHING LIMIT": 1,
        };

        return riskRank[current.status] > riskRank[highest.status]
          ? current
          : highest;
      });

      const reductionNeeded = Math.max(
        0,
        highestRisk.projected - highestRisk.limit
      );

      if (highestRisk.status === "LIMIT EXCEEDED") {
        recommendation =
          `${highestRisk.category} has exceeded its budget. ` +
          `Projected spending is ${formatCurrency(highestRisk.projected)}, ` +
          `which is ${formatCurrency(reductionNeeded)} above its limit. ` +
          `Reduce non-essential expenses to bring spending under control.`;
      } else if (highestRisk.status === "BREACH PREDICTED") {
        recommendation =
          `${highestRisk.category} is at risk of exceeding its budget. ` +
          `Projected spending is ${formatCurrency(highestRisk.projected)} ` +
          `against a limit of ${formatCurrency(highestRisk.limit)}. ` +
          `Consider reducing upcoming expenses.`;
      } else {
        recommendation =
          `${highestRisk.category} is approaching its budget limit. ` +
          `Review upcoming purchases and keep spending under control.`;
      }
    } else if (unusualSpending.length > 0) {
      const unusual = unusualSpending[0];

      recommendation =
        `${unusual.category} spending is ${Math.round(unusual.increase)}% above its historical average. ` +
        `Review recent transactions and look for opportunities to reduce expenses.`;
    }

    // TEK Potential Savings Optimizer
    const categorySavingsCandidates = budgetPredictions
      .filter(
        (budget) =>
          !budget.isOverall &&
          budget.projected > budget.limit
      )
      .map((budget) => ({
        category: budget.category || budget.name || "Category",
        projected: budget.projected,
        limit: budget.limit,
        potentialSavings: budget.projected - budget.limit,
      }));

    const savingsOpportunities =
      categorySavingsCandidates.length > 0
        ? categorySavingsCandidates
        : budgetPredictions
            .filter(
              (budget) =>
                budget.isOverall &&
                budget.projected > budget.limit
            )
            .map((budget) => ({
              category: budget.category || budget.name || "Overall",
              projected: budget.projected,
              limit: budget.limit,
              potentialSavings: budget.projected - budget.limit,
            }));

    const potentialSavings = savingsOpportunities.reduce(
      (total, opportunity) => total + opportunity.potentialSavings,
      0
    );

    const topSavingsOpportunity = [...savingsOpportunities].sort(
      (a, b) => b.potentialSavings - a.potentialSavings
    )[0] || null;
    
    // TEK Smart Budget Recovery Planner
    const recoveryDaysRemaining = Math.max(
      0,
      daysInMonth - daysElapsed
    );

    const recoveryDailyTarget =
      recoveryDaysRemaining > 0
        ? potentialSavings / recoveryDaysRemaining
        : 0;

    const recoveryStatus =
      potentialSavings <= 0
        ? "BUDGET ON TRACK"
        : recoveryDaysRemaining > 0
          ? "RECOVERY REQUIRED"
          : "MONTH-END REVIEW";

    // TEK Predictive Engine 014 - Smart Spending Action Planner
    const spendingActions = [...savingsOpportunities]
      .sort(
        (a, b) => b.potentialSavings - a.potentialSavings
      )
      .slice(0, 3)
      .map((opportunity, index) => ({
        id: index + 1,
        category: opportunity.category,
        potentialSavings: opportunity.potentialSavings,
        dailyReduction:
          recoveryDaysRemaining > 0
            ? opportunity.potentialSavings / recoveryDaysRemaining
            : opportunity.potentialSavings,
        priority:
          index === 0
            ? "HIGH PRIORITY"
            : index === 1
              ? "MEDIUM PRIORITY"
              : "LOW PRIORITY",
        action: `Reduce spending in ${opportunity.category} by ${formatCurrency(
          recoveryDaysRemaining > 0
            ? opportunity.potentialSavings / recoveryDaysRemaining
            : opportunity.potentialSavings
        )} per day.`,
      }));

    return {
      totalSpent,
      projectedTotal,
      remainingEstimate,
      budgetPredictions,
      unusualSpending,
      warnings,
      recommendation,
      potentialSavings,
      savingsOpportunities,
      topSavingsOpportunity,
      recoveryDaysRemaining,
      recoveryDailyTarget,
      recoveryStatus,
      spendingActions,
      hasHistoricalData: safeTransactions.some((transaction) => {
        const date = parseTransactionDate(transaction.date);

        return (
          date &&
          date < currentMonthStart &&
          String(transaction.type || "").toLowerCase() === "expense"
        );
      }),
    };
  }, [safeTransactions, safeBudgets, formatCurrency]);

  // TEK Unified Financial Risk Assessment
  const unifiedRisk = useMemo(() => {
    const warnings = predictiveSpending.warnings;

    const exceededBudget = warnings.find(
      (budget) => budget.status === "LIMIT EXCEEDED"
    );

    if (forecastData.riskLabel === "HIGH FINANCIAL RISK") {
      return {
        label: "HIGH FINANCIAL RISK",
        message: forecastData.riskMessage,
      };
    }

    if (exceededBudget) {
      return {
        label: "HIGH FINANCIAL RISK",
        message: `${exceededBudget.category || exceededBudget.name || "A budget"} has exceeded its spending limit. Its projected spending is ${formatCurrency(exceededBudget.projected)} against a limit of ${formatCurrency(exceededBudget.limit)}. Reduce non-essential expenses.`,
      };
    }

    const breachBudget = warnings.find(
      (budget) => budget.status === "BREACH PREDICTED"
    );

    if (breachBudget) {
      return {
        label: "ELEVATED BUDGET RISK",
        message: `${breachBudget.name || "A budget"} is projected to exceed its spending limit before month-end. Monitor upcoming expenses.`,
      };
    }

    const approachingBudget = warnings.find(
      (budget) => budget.status === "APPROACHING LIMIT"
    );

    if (approachingBudget) {
      return {
        label: "MODERATE BUDGET RISK",
        message: `${approachingBudget.name || "A budget"} is approaching its projected spending limit. Monitor upcoming expenses.`,
      };
    }

    return {
      label: forecastData.riskLabel,
      message: forecastData.riskMessage,
    };
  }, [forecastData, predictiveSpending, formatCurrency]);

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

        <section
          className="tek-analytics-insights"
          style={{ marginBottom: "28px" }}
        >
          <div className="section-heading">
            <div>
              <span className="section-eyebrow">
                TEK SYSTEM // PREDICTIVE ENGINE 005
              </span>
              <h2>Predictive Spending Intelligence</h2>
              <p>
                Forecast your spending trajectory and identify potential budget risks.
              </p>
            </div>

            <span className="status-badge">
              <Activity size={14} /> LIVE ANALYSIS
            </span>
          </div>

          <div className="analytics-stats-grid">
            <div className="analytics-stat-card">
              <span>PROJECTED MONTHLY SPENDING</span>
              <h3>{formatCurrency(predictiveSpending.projectedTotal)}</h3>
              <p>Estimated month-end expenses</p>
            </div>

            <div className="analytics-stat-card">
              <span>EXPECTED REMAINING SPEND</span>
              <h3>{formatCurrency(predictiveSpending.remainingEstimate)}</h3>
              <p>Estimated spending for the rest of this month</p>
            </div>

            <div className="analytics-stat-card">
              <span>BUDGET RISK ALERTS</span>
              <h3>
                {predictiveSpending.budgetPredictions.filter(
                  (budget) =>
                    budget.status === "LIMIT EXCEEDED" ||
                    budget.status === "BREACH PREDICTED" ||
                    budget.status === "APPROACHING LIMIT"
                ).length}
              </h3>
              <p>Budgets requiring attention</p>
            </div>
          </div>

          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">RESOURCE MONITOR</span>
                <h3>Budget Predictions</h3>
              </div>
              <ShieldCheck size={20} />
            </div>

            {predictiveSpending.budgetPredictions.length > 0 ? (
              <div className="budget-monitor-list">
                {predictiveSpending.budgetPredictions.map((budget) => (
                  <div
                    key={budget.id}
                    className="budget-monitor-item"
                    style={{ padding: "16px 0" }}
                  >
                    <div className="budget-monitor-top">
                      <strong>{budget.category}</strong>
                      <span>{budget.status}</span>
                    </div>

                    <div className="budget-progress-track">
                      <div
                        className="budget-progress-fill"
                        style={{
                          width: `${Math.min(budget.projectedUsage, 100)}%`,
                        }}
                      />
                    </div>

                    <div className="budget-monitor-bottom">
                      <span>
                        Spent: {formatCurrency(budget.spent)}
                      </span>
                      <span>
                        Limit: {formatCurrency(budget.limit)}
                      </span>
                    </div>

                    <div className="budget-monitor-bottom">
                      <span>
                        Projected: {formatCurrency(budget.projected)}
                      </span>
                      <span>
                        {budget.projected > budget.limit
                          ? `Over by ${formatCurrency(
                              budget.projected - budget.limit
                            )}`
                          : `Remaining: ${formatCurrency(
                              budget.limit - budget.projected
                            )}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p>
                No budgets available for prediction. Create a budget to activate
                budget risk monitoring.
              </p>
            )}
          </div>

          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">ANOMALY DETECTION</span>
                <h3>Unusual Spending Activity</h3>
              </div>
              <Activity size={20} />
            </div>

            {predictiveSpending.unusualSpending.length > 0 ? (
              predictiveSpending.unusualSpending.map((item) => (
                <div
                  key={item.category}
                  className="budget-monitor-item"
                  style={{ padding: "14px 0" }}
                >
                  <strong>{item.category}</strong>
                  <p>
                    Spending is approximately {item.increase}% above its
                    historical monthly average.
                  </p>
                </div>
              ))
            ) : (
              <p>
                {predictiveSpending.hasHistoricalData
                  ? "No unusual spending increases detected."
                  : "Not enough historical spending data to identify unusual activity yet."}
              </p>
            )}
          </div>

          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">TEK ADVISORY</span>
                <h3>Smart Recommendation</h3>
              </div>
              <Zap size={20} />
            </div>

            <p>{predictiveSpending.recommendation}</p>
          </div>

          {/* TEK Potential Savings Optimizer */}
          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">
                  TEK RESOURCE OPTIMIZER
                </span>
                <h3>Potential Savings Optimizer</h3>
              </div>
              <Zap size={20} />
            </div>

            <div style={{ marginTop: "18px" }}>
              <span className="section-eyebrow">
                ESTIMATED SPENDING REDUCTION TARGET
              </span>

              <h2 style={{ margin: "8px 0", color: "#22d3ee" }}>
                {formatCurrency(predictiveSpending.potentialSavings)}
              </h2>

              <p>
                Estimated reduction needed to bring projected spending within
                the identified budget limits. Actual savings are not guaranteed.
              </p>
            </div>

            {predictiveSpending.topSavingsOpportunity ? (
              <div style={{ marginTop: "18px" }}>
                <span className="section-eyebrow">TOP SAVINGS OPPORTUNITY</span>

                <h3 style={{ marginTop: "8px" }}>
                  {predictiveSpending.topSavingsOpportunity.category}
                </h3>

                <p>
                  Projected spending:{" "}
                  {formatCurrency(
                    predictiveSpending.topSavingsOpportunity.projected
                  )}
                </p>

                <p>
                  Budget limit:{" "}
                  {formatCurrency(
                    predictiveSpending.topSavingsOpportunity.limit
                  )}
                </p>

                <p>
                  Reduction target:{" "}
                  <strong>
                    {formatCurrency(
                      predictiveSpending.topSavingsOpportunity.potentialSavings
                    )}
                  </strong>
                </p>
              </div>
            ) : (
              <p style={{ marginTop: "16px" }}>
                No projected budget overruns detected. Keep maintaining your
                current spending discipline.
              </p>
            )}
          </div>

          {/* TEK Smart Budget Recovery Planner */}
          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">
                  TEK SYSTEM // PREDICTIVE ENGINE 013
                </span>
                <h3>Smart Budget Recovery Planner</h3>
              </div>
              <ShieldCheck size={20} />
            </div>

            <div style={{ marginTop: "18px" }}>
              <span className="section-eyebrow">RECOVERY STATUS</span>

              <h2
                style={{
                  margin: "8px 0",
                  color:
                    predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                      ? "#65db9b"
                      : "#22d3ee",
                }}
              >
                {predictiveSpending.recoveryStatus}
              </h2>

              <p>
                {predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                  ? "Your projected spending is currently within the identified budget limits. Maintain your spending discipline."
                  : predictiveSpending.recoveryStatus === "RECOVERY REQUIRED"
                    ? "Your projected spending exceeds the identified budget limits. Follow the daily reduction target to help bring spending under control."
                    : "The month has ended. Review your spending and prepare your budget for the next month."}
              </p>
            </div>

            <div className="analytics-stats-grid" style={{ marginTop: "20px" }}>
              <div className="analytics-stat-card">
                <span>DAYS REMAINING</span>
                <h3>{predictiveSpending.recoveryDaysRemaining}</h3>
                <p>Days left in this month</p>
              </div>

              <div className="analytics-stat-card">
                <span>DAILY REDUCTION TARGET</span>
                <h3>
                  {formatCurrency(predictiveSpending.recoveryDailyTarget)}
                </h3>
                <p>Estimated reduction per remaining day</p>
              </div>
            </div>

            <div style={{ marginTop: "18px" }}>
              <span className="section-eyebrow">
                TOTAL RECOVERY TARGET
              </span>

              <h2 style={{ margin: "8px 0", color: "#22d3ee" }}>
                {formatCurrency(predictiveSpending.potentialSavings)}
              </h2>

              <p>
                This is the estimated spending reduction needed to bring
                projected spending within the identified budget limits.
                It is a planning target, not guaranteed savings.
              </p>
            </div>
          
          </div>

          {/* TEK Predictive Engine 014 - Smart Spending Action Planner */}
          <div className="tek-panel" style={{ marginTop: "22px" }}>
            <div className="panel-header">
              <div>
                <span className="section-eyebrow">
                  TEK SYSTEM // PREDICTIVE ENGINE 014
                </span>
                <h3>Smart Spending Action Planner</h3>
              </div>
              <Zap size={20} />
            </div>

            <p style={{ marginTop: "12px" }}>
              Convert spending predictions into practical daily actions
              to help protect your monthly budget.
            </p>

            {predictiveSpending.spendingActions.length > 0 ? (
              <div style={{ marginTop: "18px" }}>
                {predictiveSpending.spendingActions.map((action) => (
                  <div
                    key={action.id}
                    className="analytics-stat-card"
                    style={{ marginBottom: "12px" }}
                  >
                    <span className="section-eyebrow">
                      {action.priority}
                    </span>

                    <h3 style={{ margin: "8px 0" }}>
                      {action.category}
                    </h3>

                    <p>{action.action}</p>

                    <div style={{ marginTop: "12px" }}>
                      <span className="section-eyebrow">
                        POTENTIAL REDUCTION
                      </span>
                      <h3 style={{ color: "#22d3ee" }}>
                        {formatCurrency(action.potentialSavings)}
                      </h3>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ marginTop: "18px" }}>
                <h3 style={{ color: "#65db9b" }}>
                  NO ACTION REQUIRED
                </h3>
                <p>
                  No budget overruns have been identified.
                  Continue maintaining your spending discipline.
                </p>
              </div>
            )}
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

        <section className="tek-panel tek-weekly-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">
                TEK PREDICTION ENGINE / 004
              </span>
              <h2>Financial forecasting</h2>
              <p>Estimated financial performance using transaction history</p>
            </div>

            <span className="tek-chart-badge">
              <Activity size={13} /> AI PROJECTION
            </span>
          </div>

          {!forecastData.hasCurrentMonthData &&
          !forecastData.hasForecastHistory ? (
            <p>
              Not enough transaction data yet. Add income and expenses to
              activate financial forecasting.
            </p>
          ) : (
            <>
              <div className="tek-stats-grid">
                <div className="tek-stat-card">
                  <div className="tek-stat-label">
                    THIS MONTH · PROJECTED INCOME
                  </div>
                  <h3>
                    {formatCurrency(forecastData.projectedIncome)}
                  </h3>
                  <div className="tek-stat-foot">
                    ESTIMATED MONTH-END INFLOW
                  </div>
                </div>

                <div className="tek-stat-card">
                  <div className="tek-stat-label">
                    THIS MONTH · PROJECTED EXPENSES
                  </div>
                  <h3>
                    {formatCurrency(forecastData.projectedExpenses)}
                  </h3>
                  <div className="tek-stat-foot">
                    ESTIMATED MONTH-END OUTFLOW
                  </div>
                </div>

                <div className="tek-stat-card">
                  <div className="tek-stat-label">
                    THIS MONTH · PROJECTED SAVINGS
                  </div>
                  <h3>
                    {formatCurrency(forecastData.projectedSavings)}
                  </h3>
                  <div className="tek-stat-foot">
                    ESTIMATED INCOME MINUS EXPENSES
                  </div>
                </div>
              </div>

              <div className="tek-stats-grid" style={{ marginTop: 22 }}>
                <div className="tek-stat-card">
                  <div className="tek-stat-top">
                    <span className="tek-stat-icon">
                      <ShieldCheck size={19} />
                    </span>
                    <span className="tek-stat-change">
                      {forecastData.confidenceScore}%
                    </span>
                  </div>
                  <div className="tek-stat-label">FORECAST DATA COVERAGE</div>
                  <h3>{forecastData.confidenceLabel}</h3>
                  <div className="tek-stat-foot">
                    Based on available transaction history
                  </div>
                </div>

                <div className="tek-stat-card">
                  <div className="tek-stat-top">
                    <span className="tek-stat-icon">
                      {forecastData.spendingTrendPercent !== null &&
                      forecastData.spendingTrendPercent > 5 ? (
                        <TrendingUp size={19} />
                      ) : (
                        <TrendingDown size={19} />
                      )}
                    </span>
                    <span className="tek-stat-change">
                      {forecastData.spendingTrendPercent === null
                        ? "—"
                        : `${forecastData.spendingTrendPercent > 0 ? "+" : ""}${forecastData.spendingTrendPercent.toFixed(1)}%`}
                    </span>
                  </div>
                  <div className="tek-stat-label">SPENDING TREND</div>
                  <h3>{forecastData.spendingTrendLabel}</h3>
                  <div className="tek-stat-foot">
                    Latest completed month vs earlier-month average
                  </div>
                </div>

                <div className="tek-stat-card">
                  <div className="tek-stat-top">
                    <span className="tek-stat-icon">
                      <Activity size={19} />
                    </span>
                    <span className="tek-stat-change">RISK MONITOR</span>
                  </div>
                  <div className="tek-stat-label">PROJECTED FINANCIAL RISK</div>
                  <h3>{unifiedRisk.label}</h3>
                  <div className="tek-stat-foot">
                    {unifiedRisk.message}
                  </div>
                </div>
              </div>

              <p style={{ marginTop: 12 }}>
                Data coverage is a simple indicator based on available records,
                not a statistical confidence guarantee. Spending trends require
                historical monthly transactions.
              </p>

              <div className="tek-section-heading" style={{ marginTop: 28 }}>
                <div>
                  <span className="tek-section-eyebrow">
                    FUTURE RESOURCE ESTIMATE
                  </span>
                  <h2>Next month forecast</h2>
                  <p>
                    Average of the previous three completed calendar months
                  </p>
                </div>
              </div>

              {forecastData.hasForecastHistory ? (
                <>
                  <div className="tek-weekly-chart">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecastChartData}>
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

                        <Bar
                          dataKey="income"
                          name="Income"
                          fill="#56e6df"
                          radius={[6, 6, 0, 0]}
                        />

                        <Bar
                          dataKey="expenses"
                          name="Expenses"
                          fill="#ff8585"
                          radius={[6, 6, 0, 0]}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="tek-stats-grid">
                    <div className="tek-stat-card">
                      <div className="tek-stat-label">
                        NEXT MONTH · EXPECTED INCOME
                      </div>
                      <h3>{formatCurrency(forecastData.nextMonthIncome)}</h3>
                    </div>

                    <div className="tek-stat-card">
                      <div className="tek-stat-label">
                        NEXT MONTH · EXPECTED EXPENSES
                      </div>
                      <h3>{formatCurrency(forecastData.nextMonthExpenses)}</h3>
                    </div>

                    <div className="tek-stat-card">
                      <div className="tek-stat-label">
                        NEXT MONTH · EXPECTED SAVINGS
                      </div>
                      <h3>{formatCurrency(forecastData.nextMonthSavings)}</h3>
                    </div>
                  </div>

                  <p style={{ marginTop: 16 }}>
                    Forecast based on {forecastData.recordedMonths} of the
                    previous three months containing transactions.
                    These are estimates, not guaranteed outcomes.
                  </p>
                </>
              ) : (
                <p>
                  Add transactions from previous months to activate the
                  next-month forecast.
                </p>
              )}
            </>
          )}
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
