/**
 * LifeLedger Behavioral ML Persona Classifier
 *
 * Uses a 12-dimensional behavioral feature vector combining explicit survey
 * responses with observed transaction/split telemetry (when available),
 * computes cosine similarity against 4 financial persona centroids, applies
 * temperature-scaled softmax for calibrated confidence probabilities, and
 * synthesizes a curated workspace configuration (accent, dashboard widget,
 * categories, and personalized guidance).
 */

const FEATURE_KEYS = [
  "incomeStability",
  "allowanceDependence",
  "variableIncome",
  "soloAutonomy",
  "householdDependency",
  "groupSplittingFreq",
  "eventIntensity",
  "dailyCapNeed",
  "allocationRuleNeed",
  "categoryBudgetNeed",
  "savingsFocus",
  "splitToolNeed",
];

const PERSONA_CENTROIDS = {
  individual: {
    id: "individual",
    archetypeName: "Wealth Builder",
    shortBadge: "Personal Growth",
    tagline: "Focused on steady cash flow, category discipline, and long-term savings goals.",
    accentColor: "#ff5226",
    focusWidget: "budget_radar",
    heroTitle: "Total Balance",
    vector: [0.85, 0.05, 0.35, 0.95, 0.1, 0.15, 0.1, 0.25, 0.35, 0.9, 0.95, 0.15],
    recommendedBudgets: [
      { name: "Food & Dining", category: "Food & Dining", shareOfIncome: 0.15 },
      { name: "Housing & Bills", category: "Home & Utilities", shareOfIncome: 0.32 },
      { name: "Shopping & Lifestyle", category: "Shopping", shareOfIncome: 0.1 },
    ],
  },
  student: {
    id: "student",
    archetypeName: "Campus Optimizer",
    shortBadge: "Daily Runway",
    tagline: "Built around stretching monthly allowance with a live daily safe-to-spend cap.",
    accentColor: "#3b82f6",
    focusWidget: "daily_runway",
    heroTitle: "Campus Balance",
    vector: [0.2, 0.95, 0.4, 0.8, 0.1, 0.45, 0.25, 0.95, 0.15, 0.55, 0.45, 0.45],
    recommendedBudgets: [
      { name: "Canteen & Mess", category: "Canteen & Mess", shareOfIncome: 0.3 },
      { name: "Campus Transit", category: "Campus Transit", shareOfIncome: 0.12 },
      { name: "Hangouts & Coffee", category: "Hangouts", shareOfIncome: 0.15 },
    ],
  },
  family: {
    id: "family",
    archetypeName: "Household Strategist",
    shortBadge: "50 / 30 / 20 Plan",
    tagline: "Balances essentials, recurring household bills, and shared family milestones.",
    accentColor: "#10b981",
    focusWidget: "family_50_30_20",
    heroTitle: "Household Balance",
    vector: [0.9, 0.05, 0.2, 0.15, 0.98, 0.45, 0.15, 0.2, 0.98, 0.8, 0.8, 0.45],
    recommendedBudgets: [
      { name: "Groceries", category: "Groceries", shareOfIncome: 0.18 },
      { name: "Housing & EMI", category: "Housing & EMI", shareOfIncome: 0.3 },
      { name: "Utilities & Bills", category: "Utilities & Bills", shareOfIncome: 0.1 },
    ],
  },
  bachelorette: {
    id: "bachelorette",
    archetypeName: "Social & Trip Coordinator",
    shortBadge: "Group Splits",
    tagline: "Optimized for shared trips, events, and minimum-transfer group bill settlements.",
    accentColor: "#ec4899",
    focusWidget: "live_splits_hub",
    heroTitle: "Shared Pool Balance",
    vector: [0.5, 0.15, 0.45, 0.2, 0.25, 0.98, 0.98, 0.3, 0.2, 0.5, 0.35, 0.98],
    recommendedBudgets: [
      { name: "Venue & Stay", category: "Venue & Stay", shareOfIncome: 0.35 },
      { name: "Dining & Drinks", category: "Brunch & Drinks", shareOfIncome: 0.22 },
      { name: "Activities & Transport", category: "Spa & Activities", shareOfIncome: 0.18 },
    ],
  },
};

const ANSWER_WEIGHTS = {
  incomeSource: {
    salary: { incomeStability: 0.95, soloAutonomy: 0.3, savingsFocus: 0.3 },
    allowance: { allowanceDependence: 1.0, dailyCapNeed: 0.85, soloAutonomy: 0.3 },
    freelance: { variableIncome: 0.95, categoryBudgetNeed: 0.5, savingsFocus: 0.55 },
    pooled: { householdDependency: 0.9, incomeStability: 0.6, allocationRuleNeed: 0.6, splitToolNeed: 0.4 },
  },
  moneyCircle: {
    solo: { soloAutonomy: 1.0, categoryBudgetNeed: 0.55, savingsFocus: 0.5 },
    roommates: { groupSplittingFreq: 0.7, splitToolNeed: 0.75, dailyCapNeed: 0.4, allowanceDependence: 0.35 },
    family: { householdDependency: 1.0, allocationRuleNeed: 0.85, incomeStability: 0.35 },
    event_crew: { eventIntensity: 1.0, groupSplittingFreq: 0.95, splitToolNeed: 0.95 },
  },
  primaryGoal: {
    stretch_daily: { dailyCapNeed: 1.0, allowanceDependence: 0.65, categoryBudgetNeed: 0.35 },
    build_wealth: { savingsFocus: 1.0, soloAutonomy: 0.55, categoryBudgetNeed: 0.7 },
    balance_household: { allocationRuleNeed: 1.0, householdDependency: 0.85, savingsFocus: 0.45 },
    coordinate_splits: { splitToolNeed: 1.0, eventIntensity: 0.85, groupSplittingFreq: 0.85 },
  },
  splitFrequency: {
    rarely: { soloAutonomy: 0.6, groupSplittingFreq: 0.05, splitToolNeed: 0.05 },
    sometimes: { groupSplittingFreq: 0.35, splitToolNeed: 0.35 },
    weekly: { groupSplittingFreq: 0.75, splitToolNeed: 0.75, eventIntensity: 0.35 },
    constantly: { groupSplittingFreq: 1.0, splitToolNeed: 1.0, eventIntensity: 0.75 },
  },
  guardrailStyle: {
    daily_cap: { dailyCapNeed: 1.0, allowanceDependence: 0.45 },
    rule_50_30_20: { allocationRuleNeed: 1.0, householdDependency: 0.55 },
    category_caps: { categoryBudgetNeed: 1.0, savingsFocus: 0.55 },
    group_pool: { splitToolNeed: 1.0, eventIntensity: 0.8, groupSplittingFreq: 0.75 },
  },
};

function dotProduct(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return sum;
}

function magnitude(a) {
  return Math.sqrt(dotProduct(a, a)) || 1;
}

function cosineSimilarity(a, b) {
  return dotProduct(a, b) / (magnitude(a) * magnitude(b));
}

function softmax(scores, temperature = 0.22) {
  const entries = Object.entries(scores);
  const maxVal = Math.max(...entries.map(([, v]) => v));
  const exps = entries.map(([key, val]) => [key, Math.exp((val - maxVal) / temperature)]);
  const total = exps.reduce((sum, [, e]) => sum + e, 0) || 1;
  const probs = {};
  exps.forEach(([key, e]) => {
    probs[key] = Math.round((e / total) * 100);
  });
  return probs;
}

function clamp01(val) {
  return Math.max(0, Math.min(1, val));
}

/**
 * Classify user answers + optional observed behavioral signals into a curated workspace profile.
 */
function classifyUserProfile(answers = {}, observed = {}) {
  const rawFeatures = {};
  FEATURE_KEYS.forEach((k) => {
    rawFeatures[k] = 0.05;
  });

  // 1. Accumulate survey feature activations
  Object.entries(ANSWER_WEIGHTS).forEach(([questionKey, optionMap]) => {
    const selected = answers[questionKey];
    const weights = optionMap[selected];
    if (!weights) return;
    Object.entries(weights).forEach(([feat, val]) => {
      rawFeatures[feat] = clamp01((rawFeatures[feat] || 0) + val * 0.55);
    });
  });

  // 2. Blend real observed behavior from user's ledger (if any exists)
  const txCount = Number(observed.txCount) || 0;
  const avgExpense = Number(observed.avgExpense) || 0;
  const splitExpenseCount = Number(observed.splitExpenseCount) || 0;

  if (splitExpenseCount >= 2) {
    rawFeatures.splitToolNeed = clamp01(rawFeatures.splitToolNeed + 0.22);
    rawFeatures.groupSplittingFreq = clamp01(rawFeatures.groupSplittingFreq + 0.18);
  }
  if (txCount >= 10 && avgExpense > 0 && avgExpense < 45) {
    rawFeatures.dailyCapNeed = clamp01(rawFeatures.dailyCapNeed + 0.15);
  }

  const userVector = FEATURE_KEYS.map((k) => Number(rawFeatures[k].toFixed(3)));

  // 3. Score against each persona centroid via Cosine Similarity
  const similarities = {};
  Object.entries(PERSONA_CENTROIDS).forEach(([id, centroid]) => {
    similarities[id] = cosineSimilarity(userVector, centroid.vector);
  });

  const probabilities = softmax(similarities, 0.18);

  // Pick top-scoring persona
  const ranked = Object.entries(similarities).sort((a, b) => b[1] - a[1]);
  const primaryId = ranked[0][0];
  const secondaryId = ranked[1][0];
  const primary = PERSONA_CENTROIDS[primaryId];

  // Dynamically pick the dashboard focus widget based on explicit guardrail or top need
  let focusWidget = primary.focusWidget;
  if (answers.guardrailStyle === "daily_cap") focusWidget = "daily_runway";
  else if (answers.guardrailStyle === "rule_50_30_20") focusWidget = "family_50_30_20";
  else if (answers.guardrailStyle === "group_pool") focusWidget = "live_splits_hub";
  else if (answers.guardrailStyle === "category_caps") focusWidget = "budget_radar";

  // Extract top 3 defining traits for transparent ML explainability
  const traitLabels = {
    incomeStability: "Steady Cash Flow",
    allowanceDependence: "Allowance Runway",
    variableIncome: "Flexible Earnings",
    soloAutonomy: "Independent Control",
    householdDependency: "Household Planning",
    groupSplittingFreq: "Active Bill Splitting",
    eventIntensity: "Event & Trip Budgeting",
    dailyCapNeed: "Daily Safe-to-Spend",
    allocationRuleNeed: "50 / 30 / 20 Balance",
    categoryBudgetNeed: "Category Caps",
    savingsFocus: "Goal-Driven Saving",
    splitToolNeed: "Debt Simplification",
  };

  const topTraits = FEATURE_KEYS.map((k) => ({
    key: k,
    label: traitLabels[k],
    score: Math.round(rawFeatures[k] * 100),
  }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const widgetTitles = {
    daily_runway: "Daily Safe-to-Spend Tracker",
    family_50_30_20: "50 / 30 / 20 Allocation Bar",
    live_splits_hub: "Live Group Splits & Settlements",
    budget_radar: "Active Monthly Budget Radar",
  };

  return {
    lifestyleMode: primary.id,
    archetypeName: primary.archetypeName,
    shortBadge: primary.shortBadge,
    tagline: primary.tagline,
    accentColor: primary.accentColor,
    heroTitle: primary.heroTitle,
    focusWidget,
    focusWidgetLabel: widgetTitles[focusWidget] || "Active Monthly Budget Radar",
    confidence: probabilities[primaryId],
    secondaryArchetype: PERSONA_CENTROIDS[secondaryId].archetypeName,
    probabilities,
    topTraits,
    answers,
    recommendedBudgets: primary.recommendedBudgets,
    analyzedAt: new Date().toISOString(),
  };
}

module.exports = {
  classifyUserProfile,
  PERSONA_CENTROIDS,
};
