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
