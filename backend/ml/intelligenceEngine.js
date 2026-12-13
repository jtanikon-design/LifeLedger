/**
 * LifeLedger Quantitative & Unsupervised Financial Intelligence Engine
 *
 * 1. Automatic Recurring Bill & Subscription Creep Detector:
 *    - Normalizes merchant titles and clusters recurring charges via token overlap.
 *    - Detects Weekly (~7d), Bi-Weekly (~14d), and Monthly (~30d) periodicity.
 *    - Flags stealth price creep (>= 5% increase between earliest and latest cycle).
 *
 * 2. Behavioral Spending Trigger Analysis:
 *    - Weekend vs. Weekday daily spend multiplier.
 *    - Payday Drift (% of discretionary spending within 5 days after income).
 *    - Micro-Spend Leakage (cumulative share of small frequent transactions).
 *
 * 3. Monte Carlo "Can I Afford This?" Purchase Simulator:
 *    - Estimates empirical daily spend mean (mu) & std-dev (sigma) from ledger history.
 *    - Runs 1,000 Box-Muller stochastic trials over remaining month / 30-day horizon
 *      to output probability of maintaining positive cash flow, budget impact,
 *      and exact delay in days to the user's top savings goal.
 */

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "payment",
  "bill",
  "auto",
  "autopay",
  "inc",
  "llc",
  "ltd",
  "co",
  "pos",
  "upi",
  "ach",
  "debit",
  "card",
  "online",
  "monthly",
  "pass",
]);

function parseIsoDate(raw) {
  if (!raw || typeof raw !== "string") return null;
  const match = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function formatIso(dt) {
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function normalizeMerchantTokens(title) {
  const cleaned = String(title || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b\d+\b/g, " ")
    .trim();

  const tokens = cleaned
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));

  if (tokens.length > 0) return tokens;
  return cleaned ? cleaned.split(/\s+/).slice(0, 2) : ["unknown"];
}

function tokenJaccard(tokensA, tokensB) {
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function daysBetween(dateA, dateB) {
  return Math.round((dateB.getTime() - dateA.getTime()) / (1000 * 60 * 60 * 24));
}

function detectRecurringBills(transactions = []) {
  const expenses = transactions
    .filter((t) => String(t.type || "").toLowerCase() === "expense")
    .map((t) => ({
      id: t.id,
      title: String(t.title || "").trim(),
      amount: Number(t.amount) || 0,
      category: String(t.category || "Other").trim(),
      dateObj: parseIsoDate(t.date),
      dateStr: t.date,
      tokens: normalizeMerchantTokens(t.title),
    }))
    .filter((t) => t.amount > 0 && t.dateObj && t.title);

  // Fuzzy merchant clustering
  const clusters = [];
  for (const tx of expenses) {
    let matched = null;
    for (const cluster of clusters) {
      if (tokenJaccard(cluster.tokens, tx.tokens) >= 0.6) {
        matched = cluster;
        break;
      }
    }
    if (matched) {
      matched.items.push(tx);
    } else {
      clusters.push({
        tokens: tx.tokens,
        items: [tx],
      });
    }
  }

  const now = new Date();
  now.setHours(0, 0, 0, 0);

  const recurring = [];

  for (const cluster of clusters) {
    if (cluster.items.length < 2) continue;

    // Sort chronologically
    const sorted = [...cluster.items].sort(
      (a, b) => a.dateObj.getTime() - b.dateObj.getTime()
    );

    const gaps = [];
    for (let i = 1; i < sorted.length; i++) {
      const gap = daysBetween(sorted[i - 1].dateObj, sorted[i].dateObj);
      if (gap >= 4) gaps.push(gap);
    }
    if (gaps.length === 0) continue;

    const avgGap = gaps.reduce((s, g) => s + g, 0) / gaps.length;
    const gapVariance =
      gaps.reduce((s, g) => s + (g - avgGap) ** 2, 0) / gaps.length;
    const gapStd = Math.sqrt(gapVariance);

    let cadence = null;
    let monthlyMultiplier = 1;
    let cycleDays = 30;

    if (avgGap >= 24 && avgGap <= 37 && gapStd <= 7) {
      cadence = "Monthly";
      monthlyMultiplier = 1;
      cycleDays = Math.round(avgGap);
    } else if (avgGap >= 11 && avgGap <= 17 && gapStd <= 4) {
      cadence = "Bi-weekly";
      monthlyMultiplier = 2.167;
      cycleDays = 14;
    } else if (avgGap >= 5 && avgGap <= 9 && gapStd <= 2.5) {
      cadence = "Weekly";
      monthlyMultiplier = 4.333;
      cycleDays = 7;
    }

    if (!cadence) continue;

    // Require amount consistency OR gradual subscription drift (not wildly random shopping)
    const amounts = sorted.map((item) => item.amount);
    const meanAmt = amounts.reduce((s, a) => s + a, 0) / amounts.length;
    const maxDevRatio = Math.max(
      ...amounts.map((a) => Math.abs(a - meanAmt) / Math.max(meanAmt, 1))
    );

    const latest = sorted[sorted.length - 1];
    const earliest = sorted[0];

    // Discretionary categories (shopping, dining, groceries, transit) shouldn't be
    // treated as recurring subscriptions unless the price is fixed or title is a membership/plan
    const discretionaryCats = new Set([
      "food & dining",
      "groceries",
      "shopping",
      "transport",
      "transportation",
      "dining",
      "travel",
    ]);
    const titleLower = latest.title.toLowerCase();
    const looksLikeSubscription =
      /(subscription|membership|plan|pass|rent|internet|fiber|cloud|utility|utilities|insurance|gym|fitness|netflix|spotify|prime|saas|hosting|phone|mobile|electricity|water|emi|loan)/i.test(
        titleLower
      );

    if (discretionaryCats.has(latest.category.toLowerCase()) && !looksLikeSubscription) {
      // Only allow if amount is virtually identical every cycle (e.g. fixed meal plan / transit pass)
      if (maxDevRatio > 0.03) continue;
    }

    // Allow up to 28% variance for utilities & gradual subscription price hikes
    if (maxDevRatio > 0.28) continue;

    // Skip stale recurring entries older than 75 days
    const daysSinceLast = daysBetween(latest.dateObj, now);
    if (daysSinceLast > 75) continue;

    const nextExpected = new Date(latest.dateObj);
    nextExpected.setDate(nextExpected.getDate() + cycleDays);
    while (nextExpected < now && cycleDays > 0) {
      nextExpected.setDate(nextExpected.getDate() + cycleDays);
    }

    const daysUntilNext = Math.max(0, daysBetween(now, nextExpected));
    const priceChangePct =
      earliest.amount > 0
        ? ((latest.amount - earliest.amount) / earliest.amount) * 100
        : 0;
    const hasPriceHike = sorted.length >= 2 && priceChangePct >= 5;

    const monthlyCost = Number((latest.amount * monthlyMultiplier).toFixed(2));
    const annualCost = Number((monthlyCost * 12).toFixed(2));

    recurring.push({
      id: `rec-${cluster.tokens.join("-")}`,
      merchant: latest.title,
      category: latest.category,
      cadence,
      occurrences: sorted.length,
      latestAmount: Number(latest.amount.toFixed(2)),
      earliestAmount: Number(earliest.amount.toFixed(2)),
      monthlyCost,
      annualCost,
      lastChargedDate: latest.dateStr,
      nextExpectedDate: formatIso(nextExpected),
      daysUntilNext,
      dueSoon: daysUntilNext <= 14,
      hasPriceHike,
      priceChangePct: Number(priceChangePct.toFixed(1)),
      confidence: Math.min(99, Math.round(72 + sorted.length * 5 - gapStd * 2)),
    });
  }

  recurring.sort((a, b) => b.monthlyCost - a.monthlyCost);

  const totalMonthlyRecurring = Number(
    recurring.reduce((s, r) => s + r.monthlyCost, 0).toFixed(2)
  );
  const totalAnnualRecurring = Number((totalMonthlyRecurring * 12).toFixed(2));
  const priceHikeCount = recurring.filter((r) => r.hasPriceHike).length;
  const dueSoonCount = recurring.filter((r) => r.dueSoon).length;

  return {
    recurringBills: recurring,
    totalMonthlyRecurring,
    totalAnnualRecurring,
    priceHikeCount,
    dueSoonCount,
  };
}

function detectBehavioralTriggers(transactions = []) {
  const parsed = transactions
    .map((t) => ({
      ...t,
      amount: Number(t.amount) || 0,
      type: String(t.type || "").toLowerCase(),
      dateObj: parseIsoDate(t.date),
    }))
    .filter((t) => t.amount > 0 && t.dateObj);

  const expenses = parsed.filter((t) => t.type === "expense");
  const incomes = parsed
    .filter((t) => t.type === "income")
    .sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

  if (expenses.length < 4) {
    return {
      hasEnoughData: false,
      triggers: [],
      summaryMetrics: {
        weekendMultiplier: 1,
        paydayDriftPct: 0,
        microSpendPct: 0,
      },
    };
  }

  // 1. Weekend (Fri/Sat/Sun) vs Weekday (Mon-Thu) Daily Spend Ratio
  const weekendByDay = new Map();
  const weekdayByDay = new Map();

  for (const tx of expenses) {
    const dow = tx.dateObj.getDay(); // 0=Sun, 5=Fri, 6=Sat
    const key = formatIso(tx.dateObj);
    const isWeekend = dow === 0 || dow === 5 || dow === 6;
    const map = isWeekend ? weekendByDay : weekdayByDay;
    map.set(key, (map.get(key) || 0) + tx.amount);
  }

  const avgWeekendDay =
    weekendByDay.size > 0
      ? [...weekendByDay.values()].reduce((s, v) => s + v, 0) / weekendByDay.size
      : 0;
  const avgWeekdayDay =
    weekdayByDay.size > 0
      ? [...weekdayByDay.values()].reduce((s, v) => s + v, 0) / weekdayByDay.size
      : 0;

  const weekendMultiplier =
    avgWeekdayDay > 0
      ? Number((avgWeekendDay / avgWeekdayDay).toFixed(2))
      : 1;

  // 2. Payday Drift (% of non-rent expenses within 5 days after any income event)
  let totalNonHousingExpense = 0;
  let paydayWindowExpense = 0;

  for (const tx of expenses) {
    const titleLower = String(tx.title || "").toLowerCase();
    if (titleLower.includes("rent") || titleLower.includes("mortgage")) continue;
    totalNonHousingExpense += tx.amount;

    const nearIncome = incomes.some((inc) => {
      const diff = daysBetween(inc.dateObj, tx.dateObj);
      return diff >= 0 && diff <= 5;
    });
    if (nearIncome) {
      paydayWindowExpense += tx.amount;
    }
  }

  const paydayDriftPct =
    totalNonHousingExpense > 0
      ? Math.round((paydayWindowExpense / totalNonHousingExpense) * 100)
      : 0;

  // 3. Micro-Spend Leakage (small transactions <= 12% of median transaction or <= 100)
  const sortedAmts = expenses.map((e) => e.amount).sort((a, b) => a - b);
  const medianAmt = sortedAmts[Math.floor(sortedAmts.length / 2)] || 50;
  const microThreshold = Math.max(25, Math.min(120, Math.round(medianAmt * 0.65)));

  const totalExpenseSum = expenses.reduce((s, e) => s + e.amount, 0);
  const microExpenses = expenses.filter((e) => e.amount <= microThreshold);
  const microSum = microExpenses.reduce((s, e) => s + e.amount, 0);
  const microSpendPct =
    totalExpenseSum > 0 ? Math.round((microSum / totalExpenseSum) * 100) : 0;

  const triggers = [
    {
      id: "weekend_ratio",
      label: "Weekend spending surge",
      metric: `${weekendMultiplier.toFixed(1)}×`,
      score: Math.min(100, Math.round((weekendMultiplier / 2.5) * 100)),
      severity:
        weekendMultiplier >= 1.45
          ? "warning"
          : weekendMultiplier >= 1.15
            ? "watch"
            : "healthy",
      insight:
        weekendMultiplier >= 1.25
          ? `Your Fri–Sun active-day spending averages ${weekendMultiplier.toFixed(1)}× your weekday spend. Setting a weekend cap can quickly boost savings.`
          : "Your weekend and weekday spending stay evenly balanced across the week.",
    },
    {
      id: "payday_drift",
      label: "Payday splurge window",
      metric: `${paydayDriftPct}%`,
      score: Math.min(100, paydayDriftPct),
      severity:
        paydayDriftPct >= 45
          ? "warning"
          : paydayDriftPct >= 30
            ? "watch"
            : "healthy",
      insight:
        paydayDriftPct >= 35
          ? `${paydayDriftPct}% of your discretionary spend happens within 5 days of income arriving. Auto-transferring to a goal on payday helps curb this.`
          : `Only ${paydayDriftPct}% of discretionary spend occurs right after income arrives — strong pacing discipline.`,
    },
    {
      id: "micro_leakage",
      label: "Small-purchase accumulation",
      metric: `${microSpendPct}%`,
      score: Math.min(100, microSpendPct * 2),
      severity:
        microSpendPct >= 28
          ? "warning"
          : microSpendPct >= 18
            ? "watch"
            : "healthy",
      insight: `${microExpenses.length} small transactions (≤ ${microThreshold}) account for ${microSpendPct}% of total spending.`,
    },
  ];

  return {
    hasEnoughData: true,
    triggers,
    summaryMetrics: {
      weekendMultiplier,
      paydayDriftPct,
      microSpendPct,
      microThreshold,
      microCount: microExpenses.length,
    },
  };
}

/**
 * Box-Muller standard normal sampler (Gaussian N(0, 1))
 */
function sampleStandardNormal() {
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Monte Carlo "Can I Afford This?" Simulator
 */
function simulatePurchaseAffordability({
  title = "Planned purchase",
  amount = 0,
  isRecurring = false,
  category = "",
  transactions = [],
  budgets = [],
  goals = [],
}) {
  const purchaseAmount = Number(amount) || 0;
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const daysRemaining = Math.max(1, daysInMonth - now.getDate());

  // Compute current liquid balance + monthly cash flow
  let totalIncome = 0;
  let totalExpenses = 0;
  let monthlyIncome = 0;
  let monthlyExpenses = 0;

  const dailyExpenseTotals = new Map();

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    const type = String(tx.type || "").toLowerCase();
    const dt = parseIsoDate(tx.date);
    if (type === "income") {
      totalIncome += amt;
      if (dt && dt.getFullYear() === year && dt.getMonth() === month) {
        monthlyIncome += amt;
      }
    } else if (type === "expense") {
      totalExpenses += amt;
      if (dt) {
        const key = formatIso(dt);
        dailyExpenseTotals.set(key, (dailyExpenseTotals.get(key) || 0) + amt);
        if (dt.getFullYear() === year && dt.getMonth() === month) {
          monthlyExpenses += amt;
        }
      }
    }
  }

  const currentBalance = totalIncome - totalExpenses;

  // Compute empirical daily discretionary burn mean & std-dev over last 90 days
  const recentWindowDays = 60;
  const recentDailySeries = [];
  for (let i = 0; i < recentWindowDays; i++) {
    const d = new Date(year, month, now.getDate() - i);
    recentDailySeries.push(dailyExpenseTotals.get(formatIso(d)) || 0);
  }

  const dailyMean =
    recentDailySeries.reduce((s, v) => s + v, 0) / Math.max(1, recentDailySeries.length);
  const dailyVariance =
    recentDailySeries.reduce((s, v) => s + (v - dailyMean) ** 2, 0) /
    Math.max(1, recentDailySeries.length);
  const dailyStd = Math.sqrt(dailyVariance);

  // Cap extreme outliers (like rent day) so daily variance stays realistic
  const clampedDailyMean = Math.min(dailyMean, monthlyExpenses / Math.max(1, now.getDate()) || dailyMean);
  const clampedDailyStd = Math.min(dailyStd, clampedDailyMean * 0.85 + 10);

  // Horizon: remaining days in month (minimum 14 days so late-month checks remain meaningful)
  const horizonDays = isRecurring ? 30 : Math.max(10, daysRemaining);
  const effectiveMonthlyIncome =
    monthlyIncome > 0 ? monthlyIncome : totalIncome / Math.max(1, 6);
  const effectiveMonthlyExpenses =
    monthlyExpenses > 0 ? monthlyExpenses : clampedDailyMean * 30;

  // Upcoming income inflow expected only if horizon extends into next month
  const expectedInflowInHorizon =
    horizonDays > daysRemaining ? effectiveMonthlyIncome * 0.5 : 0;

  // Run 1,000 Monte Carlo trials
  const TRIALS = 1000;
  let safeCount = 0;
  let cushionCount = 0;
  const endBalances = [];

  const safetyBuffer = Math.max(150, effectiveMonthlyIncome * 0.1);

  for (let t = 0; t < TRIALS; t++) {
    let simulatedSpend = 0;
    for (let d = 0; d < horizonDays; d++) {
      const sample = clampedDailyMean + sampleStandardNormal() * clampedDailyStd;
      simulatedSpend += Math.max(0, sample);
    }

    const endBalance =
      currentBalance + expectedInflowInHorizon - purchaseAmount - simulatedSpend;
    endBalances.push(endBalance);

    if (endBalance >= 0) safeCount++;
    if (endBalance >= safetyBuffer) cushionCount++;
  }

  endBalances.sort((a, b) => a - b);
  const p10Balance = endBalances[Math.floor(TRIALS * 0.1)];
  const medianEndBalance = endBalances[Math.floor(TRIALS * 0.5)];
  const safeProbability = Math.round((safeCount / TRIALS) * 100);
  const comfortableProbability = Math.round((cushionCount / TRIALS) * 100);

  // Check matching budget impact
  let budgetImpact = null;
  if (category) {
    const normalizedCat = category.toLowerCase().trim();
    const matchingBudget = budgets.find((b) => {
      const bCat = String(b.category || "").toLowerCase().trim();
      const bName = String(b.name || "").toLowerCase().trim();
      return bCat === normalizedCat || bName.includes(normalizedCat) || bCat === "overall";
    });

    if (matchingBudget) {
      const limit = Number(matchingBudget.limit || matchingBudget.limit_amount) || 0;
      const monthCatSpent = transactions
        .filter((tx) => {
          const dt = parseIsoDate(tx.date);
          return (
            String(tx.type || "").toLowerCase() === "expense" &&
            dt &&
            dt.getFullYear() === year &&
            dt.getMonth() === month &&
            (String(matchingBudget.category || "").toLowerCase() === "overall" ||
              String(tx.category || "").toLowerCase().trim() ===
                String(matchingBudget.category || "").toLowerCase().trim())
          );
        })
        .reduce((s, tx) => s + (Number(tx.amount) || 0), 0);

      const newSpent = monthCatSpent + purchaseAmount;
      const newPct = limit > 0 ? Math.round((newSpent / limit) * 100) : 0;

      budgetImpact = {
        budgetName: matchingBudget.name,
        limit,
        currentSpent: Number(monthCatSpent.toFixed(2)),
        projectedSpent: Number(newSpent.toFixed(2)),
        projectedPct: newPct,
        wouldExceed: limit > 0 && newSpent > limit,
      };
    }
  }

  // Compute Goal Delay Impact on top incomplete savings goal
  const activeGoal = (goals || []).find(
    (g) => (Number(g.target) || 0) > (Number(g.saved) || 0)
  );
  const monthlySavingsRate = Math.max(
    1,
    effectiveMonthlyIncome - effectiveMonthlyExpenses
  );
  const dailySavingsRate = monthlySavingsRate / 30;
  const goalDelayDays = activeGoal
    ? Math.max(
        1,
        Math.round(
          (isRecurring ? purchaseAmount * 3 : purchaseAmount) /
            Math.max(dailySavingsRate, 5)
        )
      )
    : 0;

  // Determine clear verdict
  let verdict = "Safe to Buy";
  let verdictTone = "safe";
  let recommendedAction =
    "This fits comfortably within your projected cash flow and safety buffer.";

  if (
    safeProbability < 55 ||
    purchaseAmount > currentBalance ||
    (isRecurring && purchaseAmount > monthlySavingsRate * 0.45)
  ) {
    verdict = "High Risk";
    verdictTone = "danger";
    const waitDays = Math.min(
      60,
      Math.max(7, Math.ceil(purchaseAmount / Math.max(dailySavingsRate, 10)))
    );
    recommendedAction = `This creates significant cash-flow strain (${safeProbability}% safe probability). Consider waiting ~${waitDays} days or trimming daily discretionary spend first.`;
  } else if (
    comfortableProbability < 75 ||
    (budgetImpact && budgetImpact.wouldExceed) ||
    goalDelayDays >= 25
  ) {
    verdict = "Proceed Carefully";
    verdictTone = "warning";
    recommendedAction = budgetImpact?.wouldExceed
      ? `You have the cash, but this pushes "${budgetImpact.budgetName}" to ${budgetImpact.projectedPct}% of its monthly limit.`
      : `Affordable on paper, but it tightens your safety cushion and pushes your top savings goal back by ~${goalDelayDays} days.`;
  }

  return {
    title: String(title || "Planned purchase").trim(),
    amount: Number(purchaseAmount.toFixed(2)),
    isRecurring: Boolean(isRecurring),
    annualizedCost: isRecurring ? Number((purchaseAmount * 12).toFixed(2)) : null,
    trialsRun: TRIALS,
    horizonDays,
    currentBalance: Number(currentBalance.toFixed(2)),
    projectedMedianBalance: Number(medianEndBalance.toFixed(2)),
    worstCaseP10Balance: Number(p10Balance.toFixed(2)),
    safeProbability,
    comfortableProbability,
    verdict,
    verdictTone,
    budgetImpact,
    topGoalName: activeGoal?.name || null,
    goalDelayDays,
    recommendedAction,
  };
}

module.exports = {
  detectRecurringBills,
  detectBehavioralTriggers,
  simulatePurchaseAffordability,
};
