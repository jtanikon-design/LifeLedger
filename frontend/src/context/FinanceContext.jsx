
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import API from "../services/api";

const FinanceContext = createContext(null);

const initialTransactions = [
  { id: 1, title: "Monthly Salary", amount: 45000, category: "Salary", type: "income", date: "2026-12-01" },
  { id: 2, title: "Grocery Shopping", amount: 1800, category: "Food", type: "expense", date: "2026-12-02" },
  { id: 3, title: "Freelance Project", amount: 8000, category: "Freelance", type: "income", date: "2026-12-03" },
  { id: 4, title: "Electricity Bill", amount: 1200, category: "Utilities", type: "expense", date: "2026-12-04" },
  { id: 5, title: "Movie Night", amount: 650, category: "Entertainment", type: "expense", date: "2026-12-05" },
  { id: 6, title: "Online Shopping", amount: 2400, category: "Shopping", type: "expense", date: "2026-12-05" },
  { id: 7, title: "Investment Return", amount: 2500, category: "Investment", type: "income", date: "2026-12-06" },
  { id: 8, title: "Internet Bill", amount: 799, category: "Utilities", type: "expense", date: "2026-12-06" },
];

const initialBudgets = [
  { id: 1, name: "Food & Dining", category: "Lifestyle", limit: 8000, spent: 5200 },
  { id: 2, name: "Transportation", category: "Travel", limit: 4000, spent: 1800 },
  { id: 3, name: "Shopping", category: "Lifestyle", limit: 5000, spent: 4200 },
  { id: 4, name: "Home & Utilities", category: "Essentials", limit: 6000, spent: 2500 },
  { id: 5, name: "Health & Fitness", category: "Wellness", limit: 3000, spent: 900 },
  { id: 6, name: "Entertainment", category: "Lifestyle", limit: 2500, spent: 2200 },
];

const initialGoals = [
  { id: 1, name: "Emergency Fund", target: 100000, saved: 35000, deadline: "2027-12-31" },
  { id: 2, name: "New Laptop", target: 75000, saved: 42000, deadline: "2027-06-30" },
  { id: 3, name: "Dream Vacation", target: 50000, saved: 18000, deadline: "2027-10-31" },
  { id: 4, name: "Investment Fund", target: 200000, saved: 65000, deadline: "2028-12-31" },
];

function loadData(key, fallback) {
  try {
    const saved = localStorage.getItem(key);
    return saved ? JSON.parse(saved) : fallback;
  } catch {
    return fallback;
  }
}

function normalizeBudgets(savedBudgets) {
  if (!Array.isArray(savedBudgets)) return initialBudgets;

  return savedBudgets.map((budget, index) => ({
    ...budget,
    id: budget.id ?? Date.now() + index,
    name: budget.name || budget.category || "Unnamed Budget",
    category: budget.category || "Custom",
    limit: Number(budget.limit) || 0,
    spent: Number(budget.spent) || 0,
  }));
}

function normalizeDatabaseBudget(budget) {
  return {
    id: budget.id,
    name: budget.name,
    category: budget.category || "Custom",
    limit: Number(budget.limit_amount) || 0,
    spent: Number(budget.spent) || 0,
  };
}

// Convert SQLite goal format into frontend format
function normalizeDatabaseGoal(goal) {
  return {
    id: goal.id,
    name: goal.name,
    target: Number(goal.target) || 0,
    saved: Number(goal.saved) || 0,
    deadline: goal.deadline || "",
    color: goal.color || "",
  };
}

export function FinanceProvider({ children }) {
  const [transactions, setTransactions] = useState(() => {
    const saved = loadData("lifeledger-transactions", initialTransactions);
    return Array.isArray(saved) ? saved : initialTransactions;
  });

  const [budgets, setBudgets] = useState(() =>
    normalizeBudgets(loadData("lifeledger-budgets", initialBudgets))
  );

  const [goals, setGoals] = useState(() => {
    const saved = loadData("lifeledger-goals", initialGoals);
    return Array.isArray(saved) ? saved : initialGoals;
  });

  const [currency, setCurrency] = useState(() => {
    const preferences = loadData("lifeledger-preferences", {});
    return preferences.currency || "INR";
  });

  // Prevent duplicate database synchronization in StrictMode
  const syncStarted = useRef(false);
  const budgetSyncStarted = useRef(false);
  const goalSyncStarted = useRef(false);

  // Load and migrate transactions
  useEffect(() => {
    if (syncStarted.current) return;

    syncStarted.current = true;

    const syncTransactions = async () => {
      try {
        const response = await API.get("/transactions");

        let serverTransactions = response.data.transactions || [];

        const migrationKey = "lifeledger-transactions-migrated-to-api";
        const migrationComplete =
          localStorage.getItem(migrationKey) === "true";

        if (!migrationComplete) {
          const legacyTransactions = loadData(
            "lifeledger-transactions",
            initialTransactions
          );

          if (Array.isArray(legacyTransactions)) {
            for (const transaction of legacyTransactions) {
              const validTransaction =
                transaction &&
                transaction.title &&
                ["income", "expense"].includes(transaction.type) &&
                Number.isFinite(Number(transaction.amount)) &&
                Number(transaction.amount) > 0 &&
                transaction.date;

              if (!validTransaction) continue;

              const alreadyExists = serverTransactions.some(
                (saved) =>
                  saved.title === transaction.title &&
                  Number(saved.amount) === Number(transaction.amount) &&
                  saved.type === transaction.type &&
                  saved.category === (transaction.category || "Other") &&
                  saved.date === transaction.date
              );

              if (alreadyExists) continue;

              const savedResponse = await API.post("/transactions", {
                title: transaction.title,
                amount: Number(transaction.amount),
                type: transaction.type,
                category: transaction.category || "Other",
                date: transaction.date,
              });

              serverTransactions.push(savedResponse.data.transaction);
            }
          }

          localStorage.setItem(migrationKey, "true");
        }

        const updatedResponse = await API.get("/transactions");

        setTransactions(updatedResponse.data.transactions || []);

        console.log("LIFELEDGER TRANSACTIONS SYNCED WITH DATABASE");
      } catch (error) {
        console.error("Transaction database sync failed:", error);
        window.alert(
          "Could not connect to the LifeLedger database. Please make sure the backend server is running."
        );
      }
    };

    syncTransactions();
  }, []);

  // Load and migrate budgets
  useEffect(() => {
    if (budgetSyncStarted.current) return;

    budgetSyncStarted.current = true;

    const syncBudgets = async () => {
      try {
        const response = await API.get("/budgets");

        let serverBudgets = response.data.budgets || [];

        const migrationKey = "lifeledger-budgets-migrated-to-api";
        const migrationComplete =
          localStorage.getItem(migrationKey) === "true";

        if (!migrationComplete) {
          const legacyBudgets = normalizeBudgets(
            loadData("lifeledger-budgets", initialBudgets)
          );

          for (const budget of legacyBudgets) {
            const validBudget =
              budget &&
              budget.name &&
              Number.isFinite(Number(budget.limit)) &&
              Number(budget.limit) > 0;

            if (!validBudget) continue;

            const alreadyExists = serverBudgets.some(
              (saved) =>
                saved.name === budget.name &&
                saved.category === (budget.category || "Other") &&
                Number(saved.limit_amount) === Number(budget.limit) &&
                Number(saved.spent) === Number(budget.spent || 0)
            );

            if (alreadyExists) continue;

            const savedResponse = await API.post("/budgets", {
              name: budget.name,
              category: budget.category || "Other",
              limit: Number(budget.limit),
              spent: Number(budget.spent) || 0,
            });

            serverBudgets.push(savedResponse.data.budget);
          }

          localStorage.setItem(migrationKey, "true");
        }

        const updatedResponse = await API.get("/budgets");

        setBudgets(
          (updatedResponse.data.budgets || []).map(normalizeDatabaseBudget)
        );

        console.log("LIFELEDGER BUDGETS SYNCED WITH DATABASE");
      } catch (error) {
        console.error("Budget database sync failed:", error);

        window.alert(
          error.response?.data?.message ||
          "Could not load budgets from the database. Please check your backend server."
        );
      }
    };

    syncBudgets();
  }, []);

  // Load and migrate goals
  useEffect(() => {
    if (goalSyncStarted.current) return;

    goalSyncStarted.current = true;

    const syncGoals = async () => {
      try {
        const response = await API.get("/goals");

        let serverGoals = response.data.goals || [];

        const migrationKey = "lifeledger-goals-migrated-to-api";
        const migrationComplete =
          localStorage.getItem(migrationKey) === "true";

        if (!migrationComplete) {
          const legacyGoals = loadData(
            "lifeledger-goals",
            initialGoals
          );

          if (Array.isArray(legacyGoals)) {
            for (const goal of legacyGoals) {
              const validGoal =
                goal &&
                goal.name &&
                Number.isFinite(Number(goal.target)) &&
                Number(goal.target) > 0;

              if (!validGoal) continue;

              const alreadyExists = serverGoals.some(
                (saved) =>
                  saved.name === goal.name &&
                  Number(saved.target) === Number(goal.target) &&
                  Number(saved.saved) === Number(goal.saved || 0) &&
                  (saved.deadline || "") === (goal.deadline || "")
              );

              if (alreadyExists) continue;

              const savedResponse = await API.post("/goals", {
                name: goal.name,
                target: Number(goal.target),
                saved: Number(goal.saved) || 0,
                deadline: goal.deadline || "",
                color: goal.color || "",
              });

              serverGoals.push(savedResponse.data.goal);
            }
          }

          localStorage.setItem(migrationKey, "true");
        }

        const updatedResponse = await API.get("/goals");

        setGoals(
          (updatedResponse.data.goals || []).map(normalizeDatabaseGoal)
        );

        console.log("LIFELEDGER GOALS SYNCED WITH DATABASE");
      } catch (error) {
        console.error("Goal database sync failed:", error);

        window.alert(
          error.response?.data?.message ||
          "Could not load goals from the database. Please check your backend server."
        );
      }
    };

    syncGoals();
  }, []);

  // Save transactions locally as backup
  useEffect(() => {
    localStorage.setItem(
      "lifeledger-transactions",
      JSON.stringify(transactions)
    );
  }, [transactions]);

  // Save budgets locally as backup
  useEffect(() => {
    localStorage.setItem(
      "lifeledger-budgets",
      JSON.stringify(budgets)
    );
  }, [budgets]);

  // Save goals locally as backup
  useEffect(() => {
    localStorage.setItem(
      "lifeledger-goals",
      JSON.stringify(goals)
    );
  }, [goals]);

  // Save currency preference
  useEffect(() => {
    const preferences = loadData("lifeledger-preferences", {});

    localStorage.setItem(
      "lifeledger-preferences",
      JSON.stringify({
        ...preferences,
        currency,
      })
    );
  }, [currency]);

  // Shared currency formatter
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Number(amount) || 0);
  };

  // ADD TRANSACTION TO SQLITE
  const addTransaction = async (transaction) => {
    try {
      const response = await API.post("/transactions", transaction);

      const savedTransaction = response.data.transaction;

      setTransactions((previous) => [
        savedTransaction,
        ...previous,
      ]);

      return savedTransaction;
    } catch (error) {
      console.error("Could not add transaction:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not save transaction. Check your backend server."
      );

      return null;
    }
  };

  // DELETE TRANSACTION FROM SQLITE
  const deleteTransaction = async (id) => {
    try {
      await API.delete(`/transactions/${id}`);

      setTransactions((previous) =>
        previous.filter((transaction) => transaction.id !== id)
      );

      return true;
    } catch (error) {
      console.error("Could not delete transaction:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not delete transaction."
      );

      return false;
    }
  };

  // ADD BUDGET TO SQLITE
  const addBudget = async (budget) => {
    try {
      const response = await API.post("/budgets", {
        name: budget.name || budget.category || "Unnamed Budget",
        category: budget.category || "Custom",
        limit: Number(budget.limit),
        spent: Number(budget.spent) || 0,
      });

      const savedBudget = normalizeDatabaseBudget(response.data.budget);

      setBudgets((previous) => [
        ...previous,
        savedBudget,
      ]);

      return savedBudget;
    } catch (error) {
      console.error("Could not add budget:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not save budget. Check your backend server."
      );

      return null;
    }
  };

  // UPDATE BUDGET IN SQLITE
  const updateBudget = async (id, updatedBudget) => {
    try {
      const currentBudget = budgets.find(
        (budget) => String(budget.id) === String(id)
      );

      if (!currentBudget) return false;

      const mergedBudget = {
        ...currentBudget,
        ...updatedBudget,
      };

      const response = await API.put(`/budgets/${id}`, {
        name: mergedBudget.name,
        category: mergedBudget.category || "Custom",
        limit: Number(mergedBudget.limit),
        spent: Number(mergedBudget.spent) || 0,
      });

      const savedBudget = normalizeDatabaseBudget(response.data.budget);

      setBudgets((previous) =>
        previous.map((budget) =>
          String(budget.id) === String(id) ? savedBudget : budget
        )
      );

      return true;
    } catch (error) {
      console.error("Could not update budget:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not update budget. Check your backend server."
      );

      return false;
    }
  };

  // DELETE BUDGET FROM SQLITE
  const deleteBudget = async (id) => {
    try {
      await API.delete(`/budgets/${id}`);

      setBudgets((previous) =>
        previous.filter((budget) => String(budget.id) !== String(id))
      );

      return true;
    } catch (error) {
      console.error("Could not delete budget:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not delete budget."
      );

      return false;
    }
  };

  // ADD GOAL TO SQLITE
  const addGoal = async (goal) => {
    try {
      const response = await API.post("/goals", {
        name: goal.name,
        target: Number(goal.target),
        saved: Number(goal.saved) || 0,
        deadline: goal.deadline || "",
        color: goal.color || "",
      });

      const savedGoal = normalizeDatabaseGoal(response.data.goal);

      setGoals((previous) => [
        ...previous,
        savedGoal,
      ]);

      return savedGoal;
    } catch (error) {
      console.error("Could not add goal:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not save goal. Check your backend server."
      );

      return null;
    }
  };

  // UPDATE GOAL IN SQLITE
  const updateGoal = async (id, updatedGoal) => {
    try {
      const currentGoal = goals.find(
        (goal) => String(goal.id) === String(id)
      );

      if (!currentGoal) return false;

      const mergedGoal = {
        ...currentGoal,
        ...updatedGoal,
      };

      const response = await API.put(`/goals/${id}`, {
        name: mergedGoal.name,
        target: Number(mergedGoal.target),
        saved: Number(mergedGoal.saved) || 0,
        deadline: mergedGoal.deadline || "",
        color: mergedGoal.color || "",
      });

      const savedGoal = normalizeDatabaseGoal(response.data.goal);

      setGoals((previous) =>
        previous.map((goal) =>
          String(goal.id) === String(id) ? savedGoal : goal
        )
      );

      return true;
    } catch (error) {
      console.error("Could not update goal:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not update goal. Check your backend server."
      );

      return false;
    }
  };

  // DELETE GOAL FROM SQLITE
  const deleteGoal = async (id) => {
    try {
      await API.delete(`/goals/${id}`);

      setGoals((previous) =>
        previous.filter((goal) => String(goal.id) !== String(id))
      );

      return true;
    } catch (error) {
      console.error("Could not delete goal:", error);

      window.alert(
        error.response?.data?.message ||
        "Could not delete goal."
      );

      return false;
    }
  };

  // FINANCIAL TOTALS
  const totalIncome = transactions
    .filter((item) => item.type === "income")
    .reduce((total, item) => total + Number(item.amount || 0), 0);

  const totalExpenses = transactions
    .filter((item) => item.type === "expense")
    .reduce((total, item) => total + Number(item.amount || 0), 0);

  const balance = totalIncome - totalExpenses;

  const value = {
    transactions,
    setTransactions,
    addTransaction,
    deleteTransaction,

    budgets,
    setBudgets,
    addBudget,
    updateBudget,
    deleteBudget,

    goals,
    setGoals,
    addGoal,
    updateGoal,
    deleteGoal,

    totalIncome,
    totalExpenses,
    balance,

    currency,
    setCurrency,
    formatCurrency,
  };

  return (
    <FinanceContext.Provider value={value}>
      {children}
    </FinanceContext.Provider>
  );
}

export function useFinance() {
  const context = useContext(FinanceContext);

  if (!context) {
    throw new Error("useFinance must be used inside FinanceProvider");
  }

  return context;
}
