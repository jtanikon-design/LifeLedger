export const categoryAliases = {
  "food & dining": [
    "food",
    "dining",
    "groceries",
    "restaurant",
    "canteen & mess",
    "brunch & drinks",
  ],
  "canteen & mess": ["canteen & mess", "food", "food & dining", "groceries"],
  groceries: ["groceries", "food", "food & dining"],
  "brunch & drinks": ["brunch & drinks", "food", "dining", "food & dining"],
  transportation: [
    "transport",
    "transportation",
    "travel",
    "fuel",
    "commute",
    "campus transit",
    "party transport",
  ],
  "campus transit": ["campus transit", "transport", "transportation", "commute"],
  "party transport": ["party transport", "transport", "transportation", "travel"],
  shopping: ["shopping", "online shopping", "outfits & glam", "gifts & favors"],
  "outfits & glam": ["outfits & glam", "shopping"],
  "gifts & favors": ["gifts & favors", "shopping"],
  "home & utilities": [
    "bills",
    "utilities",
    "utilities & bills",
    "electricity",
    "internet",
    "rent",
    "home",
    "housing & emi",
    "hostel / pg",
  ],
  "housing & emi": ["housing & emi", "rent", "home", "home & utilities"],
  "hostel / pg": ["hostel / pg", "rent", "home & utilities"],
  "utilities & bills": ["utilities & bills", "bills", "utilities", "home & utilities"],
  "health & fitness": ["health", "fitness", "medical", "wellness", "healthcare"],
  healthcare: ["healthcare", "health", "medical", "health & fitness"],
  entertainment: [
    "entertainment",
    "movies",
    "movie",
    "games",
    "hangouts",
    "family outings",
    "spa & activities",
  ],
  hangouts: ["hangouts", "entertainment", "food"],
  "family outings": ["family outings", "entertainment", "travel"],
  "spa & activities": ["spa & activities", "entertainment", "wellness"],
  "textbooks & print": ["textbooks & print", "education", "books"],
  "kids & education": ["kids & education", "education", "school", "tuition"],
  "insurance & tax": ["insurance & tax", "insurance", "tax", "bills"],
  subscriptions: ["subscriptions", "bills", "entertainment"],
  "venue & stay": ["venue & stay", "travel", "hotel", "stay"],
  "decor & props": ["decor & props", "shopping", "decor"],
};

export function parseTransactionDate(value) {
  if (!value) return null;

  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);

  const date = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

export function isBudgetOverall(category) {
  const normalized = String(category || "Overall").toLowerCase().trim();
  return normalized === "overall" || normalized === "custom";
}

export function matchesBudgetCategory(budgetCategory, transactionCategory) {
  const normalizedBudget = String(budgetCategory || "Overall")
    .toLowerCase()
    .trim();
  const normalizedTransaction = String(transactionCategory || "")
    .toLowerCase()
    .trim();

  if (isBudgetOverall(normalizedBudget)) {
    return true;
  }

  return (
    normalizedBudget === normalizedTransaction ||
    (categoryAliases[normalizedBudget] || []).includes(normalizedTransaction)
  );
}

export function getBudgetSpentForCurrentMonth(budget, transactions, referenceDate = new Date()) {
  const budgetCategory = String(budget?.category || "Overall")
    .toLowerCase()
    .trim();

  const targetYear = referenceDate.getFullYear();
  const targetMonth = referenceDate.getMonth();

  return (Array.isArray(transactions) ? transactions : [])
    .filter((transaction) => {
      if (String(transaction?.type || "").toLowerCase() !== "expense") {
        return false;
      }

      const date = parseTransactionDate(transaction.date);
      if (
        !date ||
        date.getFullYear() !== targetYear ||
        date.getMonth() !== targetMonth
      ) {
        return false;
      }

      return matchesBudgetCategory(budgetCategory, transaction.category);
    })
    .reduce((total, transaction) => total + (Number(transaction.amount) || 0), 0);
}

export function getCurrencyLocale(currency) {
  const map = {
    USD: "en-US",
    INR: "en-IN",
    EUR: "de-DE",
    GBP: "en-GB",
  };
  return map[currency] || "en-US";
}

export function formatMonthLabel(year, monthIndex, currencyOrLocale = "USD") {
  const isLocaleTag =
    typeof currencyOrLocale === "string" && currencyOrLocale.includes("-");
  const baseLocale = isLocaleTag
    ? currencyOrLocale.trim()
    : getCurrencyLocale(currencyOrLocale);
  const resolvedLocale = baseLocale.includes("-u-")
    ? baseLocale
    : `${baseLocale}-u-nu-latn`;

  return new Date(year, monthIndex, 1).toLocaleDateString(resolvedLocale, {
    month: "long",
    year: "numeric",
  });
}

/**
 * Computes total monthly budget limit & spent without double-counting when a user
 * has both an "Overall" budget and individual category budgets.
 */
export function getCombinedBudgetSummary(budgets, transactions, referenceDate = new Date()) {
  const safeBudgets = Array.isArray(budgets) ? budgets : [];
  const safeTransactions = Array.isArray(transactions) ? transactions : [];

  const overallBudgets = safeBudgets.filter((b) => isBudgetOverall(b.category));
  const categoryBudgets = safeBudgets.filter((b) => !isBudgetOverall(b.category));

  const overallLimit = overallBudgets.reduce(
    (sum, b) => sum + (Number(b.limit) || 0),
    0
  );
  const categoryLimit = categoryBudgets.reduce(
    (sum, b) => sum + (Number(b.limit) || 0),
    0
  );

  const hasBothTypes = overallBudgets.length > 0 && categoryBudgets.length > 0;
  const totalBudget =
    overallBudgets.length > 0 ? overallLimit : categoryLimit;

  const targetYear = referenceDate.getFullYear();
  const targetMonth = referenceDate.getMonth();

  // Sum each matching monthly expense AT MOST ONCE across all active budgets
  const totalSpent = safeTransactions
    .filter((tx) => {
      if (String(tx?.type || "").toLowerCase() !== "expense") return false;
      const d = parseTransactionDate(tx.date);
      if (!d || d.getFullYear() !== targetYear || d.getMonth() !== targetMonth) {
        return false;
      }
      if (overallBudgets.length > 0) {
        return true;
      }
      return categoryBudgets.some((b) =>
        matchesBudgetCategory(b.category, tx.category)
      );
    })
    .reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

  return {
    totalBudget,
    totalSpent,
    remaining: totalBudget - totalSpent,
    usage: totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0,
    hasBothTypes,
    hasOverallBudget: overallBudgets.length > 0,
  };
}

