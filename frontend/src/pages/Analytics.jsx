
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Zap,
  TrendingUp,
  TrendingDown,
  ShieldCheck,
  CalendarDays,
  PieChart as PieIcon,
  Repeat,
  AlertTriangle,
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
import API from "../services/api";
import AppShell from "../components/AppShell";
import {
  getBudgetSpentForCurrentMonth,
  isBudgetOverall,
  parseTransactionDate,
} from "../utils/budgetCategories";

const categoryColors = [
  "#ff5226",
  "#facc15",
  "#10d990",
  "#9b6dff",
  "#38bdf8",
  "#ec4899",
  "#fb923c",
];

const currencyLocales = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
};

function Analytics() {
  const [period, setPeriod] = useState("6M");

  const {
    transactions,
    budgets,
    formatCurrency,
    currency,
  } = useFinance();

  const safeTransactions = useMemo(
    () => (Array.isArray(transactions) ? transactions : []),
    [transactions]
  );

  const safeBudgets = useMemo(
    () => (Array.isArray(budgets) ? budgets : []),
    [budgets]
  );

  const [intelligence, setIntelligence] = useState(null);

  useEffect(() => {
    let active = true;
    API.get("/insights/intelligence")
      .then((res) => {
        if (active && res.data?.success) {
          setIntelligence(res.data);
        }
      })
      .catch(() => {
        // Non-blocking intelligence fetch
      });
    return () => {
      active = false;
    };
  }, [safeTransactions.length]);

  const formatCompact = (amount) => {
    const absoluteAmount = Math.abs(Number(amount) || 0);
    const activeCurrency = currency || "INR";

    const formatted = new Intl.NumberFormat(
      currencyLocales[activeCurrency] || "en-IN",
      {
        style: "currency",
        currency: activeCurrency,
        notation: "compact",
        maximumFractionDigits: 0,
      }
    ).format(absoluteAmount);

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

    // For 1M, break current month into 4 weekly buckets so the area chart renders a trend curve
    let selectedData = monthlyData.slice(-monthsToShow);
    if (period === "1M") {
      const daysInCurrentMonth = new Date(
        now.getFullYear(),
        now.getMonth() + 1,
        0
      ).getDate();
      const weekRanges = [
        { label: "WK 1", start: 1, end: 7 },
        { label: "WK 2", start: 8, end: 14 },
        { label: "WK 3", start: 15, end: 21 },
        { label: "WK 4", start: 22, end: daysInCurrentMonth },
      ];
      selectedData = weekRanges.map(({ label, start, end }) => {
        const weekTxns = selectedTransactions.filter((transaction) => {
          const date = parseTransactionDate(transaction.date);
          if (!date) return false;
          const day = date.getDate();
          return day >= start && day <= end;
        });

        const income = weekTxns
          .filter((t) => String(t.type || "").toLowerCase() === "income")
          .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

        const expenses = weekTxns
          .filter((t) => String(t.type || "").toLowerCase() === "expense")
          .reduce((sum, t) => sum + (Number(t.amount) || 0), 0);

        return { month: label, income, expenses };
      });
    }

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

    const forecastDivisor = recordedMonths > 0 ? recordedMonths : 3;
    const nextMonthIncome = totalPreviousIncome / forecastDivisor;
    const nextMonthExpenses = totalPreviousExpenses / forecastDivisor;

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
        const name = String(budget.name || category || "Budget").trim();

        const limit = Number(budget.limit) || 0;

        if (!category || limit <= 0) return null;

        const isOverall = isBudgetOverall(category);
        const spent = getBudgetSpentForCurrentMonth(budget, safeTransactions, now);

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
          name,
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

    const dailyAverage = daysElapsed > 0 ? totalSpent / daysElapsed : 0;

    return {
      totalSpent,
      dailyAverage,
      daysElapsed,
      daysInMonth,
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
    <AppShell
      activePage="Analytics"
      title="Analytics & Forecasts"
      subtitle="See where your money goes, track monthly trends, and spot budget risks early."
      pageClassName="tek-transactions tek-analytics"
      headerAction={
        <div className="tek-period-selector" role="group" aria-label="Analytics period">
          {[
            { value: "1M", label: "1 month" },
            { value: "3M", label: "3 months" },
            { value: "6M", label: "6 months" },
          ].map((item) => (
            <button
              key={item.value}
              className={period === item.value ? "active" : ""}
              onClick={() => setPeriod(item.value)}
              type="button"
            >
              {item.label}
            </button>
          ))}
        </div>
      }
    >
      {/* 1. PERIOD SUMMARY METRICS */}
      <section className="tek-stats-grid">
        <div className="tek-stat-card">
          <div className="tek-stat-top">
            <span className="tek-stat-icon income">
              <TrendingUp size={19} />
            </span>
            <span className="tek-stat-change">INFLOW</span>
          </div>
          <div className="tek-stat-label">TOTAL INCOME ({period})</div>
          <h3 className="ll-tabular">{formatCurrency(selectedIncome)}</h3>
          <div className="tek-stat-foot">Selected period</div>
        </div>

        <div className="tek-stat-card">
          <div className="tek-stat-top">
            <span className="tek-stat-icon expense">
              <TrendingDown size={19} />
            </span>
            <span className="tek-stat-change">OUTFLOW</span>
          </div>
          <div className="tek-stat-label">TOTAL EXPENSES ({period})</div>
          <h3 className="ll-tabular">{formatCurrency(selectedExpenses)}</h3>
          <div className="tek-stat-foot">Selected period</div>
        </div>

        <div className="tek-stat-card">
          <div className="tek-stat-top">
            <span className="tek-stat-icon">
              <ShieldCheck size={19} />
            </span>
            <span className="tek-stat-change">NET</span>
          </div>
          <div className="tek-stat-label">NET SAVINGS</div>
          <h3 className="ll-tabular">{formatCurrency(selectedSavings)}</h3>
          <div className="tek-stat-foot">Income minus expenses</div>
        </div>

        <div className="tek-stat-card">
          <div className="tek-stat-top">
            <span className="tek-stat-icon">
              <Activity size={19} />
            </span>
            <span className="tek-stat-change">RATE</span>
          </div>
          <div className="tek-stat-label">SAVINGS RATE</div>
          <h3 className="ll-tabular">{savingsRate.toFixed(1)}%</h3>
          <div className="tek-stat-foot">Share of income saved</div>
        </div>
      </section>

      {/* 2. MAIN CHARTS: INCOME VS EXPENSES + SPENDING BREAKDOWN */}
      <section className="tek-analytics-chart-grid">
        <div className="tek-panel tek-analytics-main-chart">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">CASH FLOW</span>
              <h2>Income vs expenses</h2>
              <p>Comparison across the selected {period} window</p>
            </div>

            <span className="tek-chart-badge">{currency || "INR"}</span>
          </div>

          <div className="tek-chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={selectedData}>
                <defs>
                  <linearGradient id="analyticsIncomeGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10d990" stopOpacity={0.32} />
                    <stop offset="95%" stopColor="#10d990" stopOpacity={0} />
                  </linearGradient>

                  <linearGradient id="analyticsExpenseGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff5226" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#ff5226" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray="3 5"
                  vertical={false}
                />

                <XAxis
                  dataKey="month"
                  stroke="#71717a"
                  tickLine={false}
                  axisLine={false}
                />

                <YAxis
                  stroke="#71717a"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatCompact}
                  width={65}
                />

                <Tooltip
                  contentStyle={{
                    background: "#18181c",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "12px",
                    color: "#f4f4f5",
                  }}
                  formatter={(value) => formatCurrency(value)}
                />

                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#10d990"
                  strokeWidth={2.8}
                  fill="url(#analyticsIncomeGradient)"
                />

                <Area
                  type="monotone"
                  dataKey="expenses"
                  name="Expenses"
                  stroke="#ff5226"
                  strokeWidth={2.8}
                  fill="url(#analyticsExpenseGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="tek-chart-legend">
            <span>
              <i className="income-dot" /> Income
            </span>
            <span>
              <i className="expense-dot" /> Expenses
            </span>
          </div>
        </div>

        <div className="tek-panel tek-analytics-category">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">CATEGORIES</span>
              <h2>Spending breakdown</h2>
              <p>Share of expenses by category</p>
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
                    background: "#18181c",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "12px",
                    color: "#f4f4f5",
                  }}
                  formatter={(value) => formatCurrency(value)}
                />
              </PieChart>
            </ResponsiveContainer>

            <div className="tek-donut-center">
              <span>Total spend</span>
              <strong className="ll-tabular">{formatCompact(selectedExpenses)}</strong>
            </div>
          </div>

          <div className="tek-category-legend">
            {categoryData.map((item) => (
              <div className="tek-category-legend-row" key={item.name}>
                <span>
                  <i style={{ background: item.color }} />
                  {item.name}
                </span>
                <strong className="ll-tabular">{formatCurrency(item.value)}</strong>
              </div>
            ))}

            {categoryData.length === 0 && (
              <p className="bento-muted-note">No expense categories recorded in this period.</p>
            )}
          </div>
        </div>
      </section>

      {/* 3. SPENDING PACE & ACTION PLAN */}
      <section className="tek-panel pace-section">
        {/* TIER 1: PLAIN-ENGLISH FORECAST SUMMARY */}
        <div className="pace-header">
          <div className="pace-header-copy">
            <span className="tek-section-eyebrow">MONTH-END PACE</span>
            <h2>Spending forecast &amp; action plan</h2>
            <p className="ll-tabular">
              At your current pace of{" "}
              <strong>{formatCurrency(predictiveSpending.dailyAverage)}/day</strong>{" "}
              (Day {predictiveSpending.daysElapsed} of {predictiveSpending.daysInMonth}),
              you&apos;re projected to finish the month around{" "}
              <strong>{formatCurrency(predictiveSpending.projectedTotal)}</strong>.
            </p>
          </div>

          <div
            className={`pace-status-tag ${
              predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                ? "good"
                : predictiveSpending.recoveryStatus === "RECOVERY REQUIRED"
                  ? "danger"
                  : "warning"
            }`}
          >
            <Activity size={14} />
            <span>
              {predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                ? "On track"
                : predictiveSpending.recoveryStatus === "RECOVERY REQUIRED"
                  ? "Over pace"
                  : "Month-end review"}
            </span>
          </div>
        </div>

        <div className="pace-summary-strip">
          <div className="pace-summary-col">
            <span className="pace-summary-label">Spent so far</span>
            <strong className="pace-summary-value ll-tabular">
              {formatCurrency(predictiveSpending.totalSpent)}
            </strong>
            <span className="pace-summary-sub ll-tabular">
              Day {predictiveSpending.daysElapsed} of {predictiveSpending.daysInMonth} (
              {Math.round(
                (predictiveSpending.daysElapsed /
                  Math.max(1, predictiveSpending.daysInMonth)) *
                  100
              )}
              % of month)
            </span>
          </div>

          <div className="pace-summary-col">
            <span className="pace-summary-label">Projected month-end</span>
            <strong className="pace-summary-value ll-tabular">
              {formatCurrency(predictiveSpending.projectedTotal)}
            </strong>
            <span className="pace-summary-sub ll-tabular">
              +{formatCurrency(predictiveSpending.remainingEstimate)} est. over next{" "}
              {predictiveSpending.recoveryDaysRemaining}{" "}
              {predictiveSpending.recoveryDaysRemaining === 1 ? "day" : "days"}
            </span>
          </div>

          <div className="pace-summary-col">
            <span className="pace-summary-label">Daily adjustment</span>
            <strong
              className={`pace-summary-value ll-tabular ${
                predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                  ? "is-good"
                  : "is-danger"
              }`}
            >
              {predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                ? "No cut needed"
                : `Cut ${formatCurrency(predictiveSpending.recoveryDailyTarget)}/day`}
            </strong>
            <span className="pace-summary-sub">
              {predictiveSpending.recoveryStatus === "BUDGET ON TRACK"
                ? `${predictiveSpending.budgetPredictions.length} tracked ${
                    predictiveSpending.budgetPredictions.length === 1 ? "budget" : "budgets"
                  } within limit`
                : `Saves ${formatCurrency(predictiveSpending.potentialSavings)} to stay on budget`}
            </span>
          </div>
        </div>

        {/* TIER 2: SCANNABLE 3-COLUMN BUDGET PACE TABLE */}
        <div className="pace-tier">
          <div className="pace-tier-head">
            <div>
              <h3>Budget pace by category</h3>
              <p>
                Compares what you&apos;ve spent so far against where each budget is headed by month-end.
              </p>
            </div>
            <span className="pace-tier-count ll-tabular">
              {predictiveSpending.warnings.length === 0
                ? `All ${predictiveSpending.budgetPredictions.length} on track`
                : `${predictiveSpending.warnings.length} of ${predictiveSpending.budgetPredictions.length} need attention`}
            </span>
          </div>

          {predictiveSpending.budgetPredictions.length > 0 ? (
            <div className="pace-table">
              <div className="pace-table-head">
                <span>Category &amp; spent</span>
                <span>Projected usage</span>
                <span className="pace-col-right">Month-end forecast</span>
              </div>

              {predictiveSpending.budgetPredictions.map((budget) => {
                const pct = Math.round(budget.projectedUsage || 0);
                const overBy = Math.max(0, (budget.projected || 0) - (budget.limit || 0));
                const tone =
                  budget.status === "OVER BUDGET" ||
                  budget.status === "BREACH PREDICTED" ||
                  pct >= 100
                    ? "danger"
                    : budget.status === "NEAR LIMIT" || pct >= 80
                      ? "warning"
                      : "good";
                const statusCopy =
                  overBy > 0
                    ? `Over by ${formatCurrency(overBy)}`
                    : budget.status === "NEAR LIMIT" || pct >= 80
                      ? "Near limit"
                      : "On track";

                return (
                  <div key={budget.id} className="pace-table-row">
                    <div className="pace-cell-cat">
                      <strong>{budget.category}</strong>
                      <span className="ll-tabular">
                        {formatCurrency(budget.spent)} of {formatCurrency(budget.limit)} spent
                      </span>
                    </div>

                    <div className="pace-cell-bar">
                      <div className="pace-progress-track">
                        <div
                          className={`pace-progress-fill ${tone}`}
                          style={{ width: `${Math.min(Math.max(pct, 2), 100)}%` }}
                        />
                      </div>
                      <span className={`pace-bar-pct ${tone} ll-tabular`}>{pct}%</span>
                    </div>

                    <div className="pace-cell-forecast">
                      <strong className="ll-tabular">
                        {formatCurrency(budget.projected)}
                      </strong>
                      <span className={`pace-budget-status ${tone}`}>{statusCopy}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="bento-muted-note">
              Create a budget to track projected month-end limits and early warnings.
            </p>
          )}
        </div>

        {/* TIER 3: WHAT TO DO NEXT & SPENDING SPIKES */}
        <div className="pace-bottom-grid">
          <div className="pace-subblock">
            <div className="pace-subblock-head">
              <div>
                <h3>What to do next</h3>
                <p className="pace-recommendation">{predictiveSpending.recommendation}</p>
              </div>
              <span className="pace-head-icon" aria-hidden="true">
                <Zap size={17} />
              </span>
            </div>

            {predictiveSpending.spendingActions.length > 0 && (
              <div className="pace-action-list">
                {predictiveSpending.spendingActions.slice(0, 3).map((action, idx) => (
                  <div key={action.id} className="pace-action-row">
                    <span className="pace-step-num ll-tabular">{idx + 1}</span>
                    <div className="pace-action-body">
                      <div className="pace-action-row-top">
                        <strong>{action.category}</strong>
                        <span className="pace-action-save ll-tabular">
                          Save {formatCurrency(action.potentialSavings)}
                        </span>
                      </div>
                      <p>{action.action}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="pace-subblock pace-spikes-col">
            <div className="pace-subblock-head">
              <div>
                <h3>Unusual spending spikes</h3>
                <p className="pace-recommendation">
                  Categories trending 30%+ higher than your 3-month average.
                </p>
              </div>
              <span className="pace-head-icon" aria-hidden="true">
                <ShieldCheck size={17} />
              </span>
            </div>

            {predictiveSpending.unusualSpending.length > 0 ? (
              <div className="pace-anomaly-list">
                {predictiveSpending.unusualSpending.map((item) => (
                  <div key={item.category} className="pace-anomaly-row">
                    <strong>{item.category}</strong>
                    <span className="pace-anomaly-delta ll-tabular">
                      +{Math.round(item.increase)}% above average
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="pace-calm-note">
                {predictiveSpending.hasHistoricalData
                  ? "Everything looks steady — no unusual spending spikes this month."
                  : "Log at least two months of transactions to detect spending spikes."}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* 4. WEEKLY SPENDING & NEXT MONTH FORECAST */}
      <div className="bento-two-col">
        <section className="tek-panel tek-weekly-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">THIS WEEK</span>
              <h2>Daily spending</h2>
              <p>Monday through Sunday expenses</p>
            </div>

            <span className="tek-chart-badge">
              <CalendarDays size={13} /> 7 Days
            </span>
          </div>

          <div className="tek-weekly-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyData}>
                <CartesianGrid
                  stroke="rgba(255,255,255,0.07)"
                  strokeDasharray="3 5"
                  vertical={false}
                />

                <XAxis
                  dataKey="day"
                  stroke="#71717a"
                  tickLine={false}
                  axisLine={false}
                />

                <YAxis
                  stroke="#71717a"
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={formatCompact}
                  width={56}
                />

                <Tooltip
                  contentStyle={{
                    background: "#18181c",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "12px",
                    color: "#f4f4f5",
                  }}
                  formatter={(value) => formatCurrency(value)}
                />

                <Bar
                  dataKey="amount"
                  name="Spending"
                  fill="#9b6dff"
                  radius={[8, 8, 8, 8]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="tek-panel tek-weekly-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-eyebrow">OUTLOOK</span>
              <h2>This month vs next month</h2>
              <p>Based on your recent 3-month average</p>
            </div>

            <span className="tek-chart-badge">
              <Activity size={13} /> {forecastData.confidenceScore}% coverage
            </span>
          </div>

          {!forecastData.hasCurrentMonthData && !forecastData.hasForecastHistory ? (
            <p className="bento-muted-note">
              Add income and expense records to unlock monthly projections.
            </p>
          ) : (
            <>
              <div className="tek-weekly-chart">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={forecastChartData}>
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.07)"
                      strokeDasharray="3 5"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="month"
                      stroke="#71717a"
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#71717a"
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={formatCompact}
                      width={56}
                    />
                    <Tooltip
                      contentStyle={{
                        background: "#18181c",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "12px",
                        color: "#f4f4f5",
                      }}
                      formatter={(value) => formatCurrency(value)}
                    />
                    <Bar
                      dataKey="income"
                      name="Income"
                      fill="#10d990"
                      radius={[8, 8, 8, 8]}
                      maxBarSize={32}
                    />
                    <Bar
                      dataKey="expenses"
                      name="Expenses"
                      fill="#ff5226"
                      radius={[8, 8, 8, 8]}
                      maxBarSize={32}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <p className="bento-muted-note" style={{ marginTop: 12 }}>
                <strong>Risk check:</strong> {unifiedRisk.label} — {unifiedRisk.message}
              </p>
            </>
          )}
        </section>
      </div>

      {/* 5. RECURRING BILLS & BEHAVIORAL SPENDING TRIGGERS */}
      <div className="bento-two-col">
        <section className="tek-panel">
          <div className="panel-header">
            <div>
              <span className="section-eyebrow">SUBSCRIPTION DETECTOR</span>
              <h3>Recurring bills &amp; price creep</h3>
            </div>
            <Repeat size={19} />
          </div>

          {intelligence?.recurring?.recurringBills?.length > 0 ? (
            <>
              <div className="bento-intel-summary-strip">
                <div>
                  <span>MONTHLY COMMITTED</span>
                  <strong className="ll-tabular">
                    {formatCurrency(intelligence.recurring.totalMonthlyRecurring)}
                  </strong>
                </div>
                <div>
                  <span>ANNUALIZED DRAIN</span>
                  <strong className="ll-tabular">
                    {formatCurrency(intelligence.recurring.totalAnnualRecurring)}
                  </strong>
                </div>
                <div>
                  <span>PRICE HIKES</span>
                  <strong
                    className="ll-tabular"
                    style={{
                      color:
                        intelligence.recurring.priceHikeCount > 0
                          ? "#ff5a52"
                          : "#10d990",
                    }}
                  >
                    {intelligence.recurring.priceHikeCount}
                  </strong>
                </div>
              </div>

              <div className="bento-recurring-list">
                {intelligence.recurring.recurringBills.slice(0, 6).map((item) => (
                  <div key={item.id} className="bento-recurring-row">
                    <div className="bento-recurring-main">
                      <div className="bento-recurring-title">
                        <strong>{item.merchant}</strong>
                        <span className="bento-cadence-tag">{item.cadence}</span>
                        {item.hasPriceHike && (
                          <span className="bento-hike-tag">
                            <AlertTriangle size={11} /> +{item.priceChangePct}% hike
                          </span>
                        )}
                      </div>
                      <small>
                        Next expected {item.nextExpectedDate}
                        {item.dueSoon ? ` · due in ${item.daysUntilNext}d` : ""} ·{" "}
                        {item.occurrences} cycles detected
                      </small>
                    </div>
                    <div className="bento-recurring-amt">
                      <strong className="ll-tabular">
                        {formatCurrency(item.latestAmount)}
                      </strong>
                      <small className="ll-tabular">
                        {formatCurrency(item.annualCost)}/yr
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <p className="bento-muted-note">
              Add at least two cycles of repeating expenses (or import a bank CSV) to automatically detect recurring subscriptions and price hikes.
            </p>
          )}
        </section>

        <section className="tek-panel">
          <div className="panel-header">
            <div>
              <span className="section-eyebrow">BEHAVIORAL PATTERNS</span>
              <h3>Spending triggers</h3>
            </div>
            <Activity size={19} />
          </div>

          {intelligence?.behavior?.hasEnoughData ? (
            <div className="bento-triggers-list">
              {intelligence.behavior.triggers.map((trigger) => {
                const barColor =
                  trigger.severity === "warning"
                    ? "#ff5a52"
                    : trigger.severity === "watch"
                      ? "#facc15"
                      : "#10d990";
                return (
                  <div key={trigger.id} className="bento-trigger-card">
                    <div className="bento-trigger-top">
                      <strong>{trigger.label}</strong>
                      <span
                        className="bento-trigger-metric ll-tabular"
                        style={{ color: barColor }}
                      >
                        {trigger.metric}
                      </span>
                    </div>
                    <div className="bento-bar-track">
                      <div
                        className="bento-bar-fill"
                        style={{
                          width: `${Math.min(100, Math.max(8, trigger.score))}%`,
                          background: barColor,
                        }}
                      />
                    </div>
                    <p>{trigger.insight}</p>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="bento-muted-note">
              Log a few more transactions across weekdays and weekends to uncover behavioral spending triggers like payday drift and weekend spikes.
            </p>
          )}
        </section>
      </div>

      {/* 6. KEY TAKEAWAYS */}
      <section className="tek-analytics-insights">
        <div className="tek-insight-heading">
          <Zap size={18} />
          <div>
            <span className="tek-section-eyebrow">SUMMARY</span>
            <h2>Key takeaways</h2>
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
                  ? "Positive net savings"
                  : "Spending exceeds income"}
              </h3>

              <p>
                {selectedSavings >= 0
                  ? `You saved ${savingsRate.toFixed(1)}% of your income over the selected period.`
                  : `Your expenses exceeded income by ${formatCurrency(Math.abs(selectedSavings))} over the selected period.`}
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
                  ? `${topCategory.name} is your largest category at ${formatCurrency(topCategory.value)}.`
                  : "No expense categories recorded in this period yet."}
              </p>
            </div>
          </article>

          <article className="tek-insight-card">
            <span className="tek-insight-icon positive">
              <ShieldCheck size={20} />
            </span>

            <div>
              <h3>Retained balance</h3>
              <p>
                You kept {formatCurrency(selectedSavings)} after expenses during
                the {period} period.
              </p>
            </div>
          </article>
        </div>
      </section>
    </AppShell>
  );
}

export default Analytics;
