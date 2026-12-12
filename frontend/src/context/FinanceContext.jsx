
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import API from "../services/api";
import { useAuth } from "./AuthContext";

const FinanceContext = createContext(null);

// Default data is used only as a fallback for formatting and normalization.
const initialTransactions = [];
const initialBudgets = [];
const initialGoals = [];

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

// Check whether a legacy item already exists in the database.
function sameTransaction(a, b) {
  return (
    a.title === b.title &&
    Number(a.amount) === Number(b.amount) &&
    a.type === b.type &&
    (a.category || "Other") === (b.category || "Other") &&
    a.date === b.date
  );
}

function sameBudget(a, b) {
  return (
    a.name === b.name &&
    (a.category || "Other") === (b.category || "Other") &&
    Number(a.limit_amount ?? a.limit) === Number(b.limit) &&
    Number(a.spent || 0) === Number(b.spent || 0)
  );
}

function sameGoal(a, b) {
  return (
    a.name === b.name &&
    Number(a.target) === Number(b.target) &&
    Number(a.saved || 0) === Number(b.saved || 0) &&
    (a.deadline || "") === (b.deadline || "")
  );
}

export function FinanceProvider({ children }) {
  const { user } = useAuth();

  const userId = user?.id;

  // Every account receives separate browser storage keys.
  const storagePrefix = `lifeledger-user-${userId}`;

  const transactionStorageKey = `${storagePrefix}-transactions`;
  const budgetStorageKey = `${storagePrefix}-budgets`;
  const goalStorageKey = `${storagePrefix}-goals`;
  const preferencesStorageKey = `${storagePrefix}-preferences`;

  const [transactions, setTransactions] = useState(() => {
    const saved = loadData(transactionStorageKey, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [budgets, setBudgets] = useState(() =>
    normalizeBudgets(loadData(budgetStorageKey, []))
  );

  const [goals, setGoals] = useState(() => {
    const saved = loadData(goalStorageKey, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [currency, setCurrency] = useState(() => {
    const preferences = loadData(preferencesStorageKey, {});
    return preferences.currency || "INR";
  });
  const [syncState, setSyncState] = useState("loading"); // "loading" | "synced" | "error"


  const syncStarted = useRef(false);

  // Load account data and safely handle the old browser backup.
  useEffect(() => {
    if (!userId || syncStarted.current) return;

    syncStarted.current = true;

    let cancelled = false;

    const syncFinanceData = async () => {
      try {
        // Load only the currently authenticated user's database records.
        const [
          transactionResponse,
          budgetResponse,
          goalResponse,
        ] = await Promise.all([
          API.get("/transactions"),
          API.get("/budgets"),
          API.get("/goals"),
        ]);

        let serverTransactions =
          transactionResponse.data.transactions || [];

        let serverBudgets =
          budgetResponse.data.budgets || [];

        let serverGoals =
          goalResponse.data.goals || [];

        /*
          LEGACY DATA PROTECTION

          Old versions used shared browser storage keys.
          We allow that old backup to migrate only once.

          If the old migration flags already exist, the
          previous migration has already been attempted.
          We never copy that shared backup into another account.
        */

        const ownerKey = "lifeledger-legacy-migration-owner";

        const oldMigrationFlags = [
          "lifeledger-transactions-migrated-to-api",
          "lifeledger-budgets-migrated-to-api",
          "lifeledger-goals-migrated-to-api",
        ];

        let migrationOwner = localStorage.getItem(ownerKey);

        if (!migrationOwner) {
          const oldMigrationAlreadyAttempted =
            oldMigrationFlags.some(
              (key) => localStorage.getItem(key) === "true"
            );

          if (oldMigrationAlreadyAttempted) {
            migrationOwner = "legacy-already-migrated";

            localStorage.setItem(ownerKey, migrationOwner);
          } else {
            migrationOwner = `pending-${userId}`;

            localStorage.setItem(ownerKey, migrationOwner);
          }
        }

        const currentUserOwnsLegacyData =
          migrationOwner === `pending-${userId}`;

        if (currentUserOwnsLegacyData) {
          // Migrate old transactions.
          const legacyTransactions = loadData(
            "lifeledger-transactions",
            []
          );

          if (Array.isArray(legacyTransactions)) {
            for (const transaction of legacyTransactions) {
              const valid =
                transaction &&
                transaction.title &&
                ["income", "expense"].includes(transaction.type) &&
                Number.isFinite(Number(transaction.amount)) &&
                Number(transaction.amount) > 0 &&
                transaction.date;

              if (!valid) continue;

              if (
                serverTransactions.some((saved) =>
                  sameTransaction(saved, transaction)
                )
              ) {
                continue;
              }

              const response = await API.post("/transactions", {
                title: transaction.title,
                amount: Number(transaction.amount),
                type: transaction.type,
                category: transaction.category || "Other",
                date: transaction.date,
              });

              serverTransactions.push(response.data.transaction);
            }
          }

          // Migrate old budgets.
          const legacyBudgets = normalizeBudgets(
            loadData("lifeledger-budgets", [])
          );

          for (const budget of legacyBudgets) {
            const valid =
              budget &&
              budget.name &&
              Number.isFinite(Number(budget.limit)) &&
              Number(budget.limit) > 0;

            if (!valid) continue;

            if (
              serverBudgets.some((saved) =>
                sameBudget(saved, budget)
              )
            ) {
              continue;
            }

            const response = await API.post("/budgets", {
              name: budget.name,
              category: budget.category || "Other",
              limit: Number(budget.limit),
              spent: Number(budget.spent) || 0,
            });

            serverBudgets.push(response.data.budget);
          }

          // Migrate old goals.
          const legacyGoals = loadData(
            "lifeledger-goals",
            []
          );

          if (Array.isArray(legacyGoals)) {
            for (const goal of legacyGoals) {
              const valid =
                goal &&
                goal.name &&
                Number.isFinite(Number(goal.target)) &&
                Number(goal.target) > 0;

              if (!valid) continue;

              if (
                serverGoals.some((saved) =>
                  sameGoal(saved, goal)
                )
              ) {
                continue;
              }

              const response = await API.post("/goals", {
                name: goal.name,
                target: Number(goal.target),
                saved: Number(goal.saved) || 0,
                deadline: goal.deadline || "",
                color: goal.color || "",
              });

              serverGoals.push(response.data.goal);
            }
          }

          // Migration completed for this account.
          localStorage.setItem(ownerKey, String(userId));
        }

        // Fetch the final database records after migration.
        const [
          finalTransactions,
          finalBudgets,
          finalGoals,
        ] = await Promise.all([
          API.get("/transactions"),
          API.get("/budgets"),
          API.get("/goals"),
        ]);

        if (cancelled) return;

        setTransactions(
          finalTransactions.data.transactions || []
        );

        setBudgets(
          (finalBudgets.data.budgets || []).map(
            normalizeDatabaseBudget
          )
        );

        setGoals(
          (finalGoals.data.goals || []).map(
            normalizeDatabaseGoal
          )
        );

        setSyncState("synced");

        console.log(
          `LIFELEDGER FINANCIAL DATA SYNCED FOR USER ${userId}`
        );
      } catch (error) {
        console.error("Finance database sync failed:", error);

        if (!cancelled) {
          setSyncState("error");
          window.alert(
            error.response?.data?.message ||
              "Could not connect to the LifeLedger database. Please check your backend."
          );
        }
      }
    };

    syncFinanceData();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Save transactions to this account's private browser backup.
  useEffect(() => {
    if (!userId) return;

    localStorage.setItem(
      transactionStorageKey,
      JSON.stringify(transactions)
    );
  }, [transactions, transactionStorageKey, userId]);

  // Save budgets to this account's private browser backup.
  useEffect(() => {
    if (!userId) return;

    localStorage.setItem(
      budgetStorageKey,
      JSON.stringify(budgets)
    );
  }, [budgets, budgetStorageKey, userId]);

  // Save goals to this account's private browser backup.
  useEffect(() => {
    if (!userId) return;

    localStorage.setItem(
      goalStorageKey,
      JSON.stringify(goals)
    );
  }, [goals, goalStorageKey, userId]);

  // Save this account's currency preference.
  useEffect(() => {
    if (!userId) return;

    const preferences = loadData(
      preferencesStorageKey,
      {}
    );

    localStorage.setItem(
      preferencesStorageKey,
      JSON.stringify({
        ...preferences,
        currency,
      })
    );
  }, [currency, preferencesStorageKey, userId]);

  // Shared currency formatter.
  const formatCurrency = (amount) => {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    }).format(Number(amount) || 0);
  };

  // ADD TRANSACTION.
  const addTransaction = async (transaction) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return null;
    }

    try {
      const response = await API.post(
        "/transactions",
        transaction
      );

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

  // DELETE TRANSACTION.
  const deleteTransaction = async (id) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return false;
    }

    try {
      await API.delete(`/transactions/${id}`);

      setTransactions((previous) =>
        previous.filter(
          (transaction) => transaction.id !== id
        )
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

  // ADD BUDGET.
  const addBudget = async (budget) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return null;
    }

    try {
      const response = await API.post("/budgets", {
        name: budget.name || budget.category || "Unnamed Budget",
        category: budget.category || "Custom",
        limit: Number(budget.limit),
        spent: Number(budget.spent) || 0,
      });

      const savedBudget = normalizeDatabaseBudget(
        response.data.budget
      );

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

  // UPDATE BUDGET.
  const updateBudget = async (id, updatedBudget) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return false;
    }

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

      const savedBudget = normalizeDatabaseBudget(
        response.data.budget
      );

      setBudgets((previous) =>
        previous.map((budget) =>
          String(budget.id) === String(id)
            ? savedBudget
            : budget
        )
      );

      return true;
    } catch (error) {
      console.error("Could not update budget:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not update budget. Check your backend."
      );

      return false;
    }
  };

  // DELETE BUDGET.
  const deleteBudget = async (id) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return false;
    }

    try {
      await API.delete(`/budgets/${id}`);

      setBudgets((previous) =>
        previous.filter(
          (budget) => String(budget.id) !== String(id)
        )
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

  // ADD GOAL.
  const addGoal = async (goal) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return null;
    }

    try {
      const response = await API.post("/goals", {
        name: goal.name,
        target: Number(goal.target),
        saved: Number(goal.saved) || 0,
        deadline: goal.deadline || "",
        color: goal.color || "",
      });

      const savedGoal = normalizeDatabaseGoal(
        response.data.goal
      );

      setGoals((previous) => [
        ...previous,
        savedGoal,
      ]);

      return savedGoal;
    } catch (error) {
      console.error("Could not add goal:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not save goal. Check your backend."
      );

      return null;
    }
  };

  // UPDATE GOAL.
  const updateGoal = async (id, updatedGoal) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return false;
    }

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

      const savedGoal = normalizeDatabaseGoal(
        response.data.goal
      );

      setGoals((previous) =>
        previous.map((goal) =>
          String(goal.id) === String(id)
            ? savedGoal
            : goal
        )
      );

      return true;
    } catch (error) {
      console.error("Could not update goal:", error);

      window.alert(
        error.response?.data?.message ||
          "Could not update goal. Check your backend."
      );

      return false;
    }
  };

  // DELETE GOAL.
  const deleteGoal = async (id) => {
    if (syncState !== "synced") {
      window.alert(
        syncState === "loading"
          ? "Please wait while your financial data is loading..."
          : "Cannot perform operation because database synchronization failed."
      );
      return false;
    }

    try {
      await API.delete(`/goals/${id}`);

      setGoals((previous) =>
        previous.filter(
          (goal) => String(goal.id) !== String(id)
        )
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

  // FINANCIAL TOTALS.
  const totalIncome = transactions
    .filter((item) => item.type === "income")
    .reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    );

  const totalExpenses = transactions
    .filter((item) => item.type === "expense")
    .reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    );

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
    syncState,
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
    throw new Error(
      "useFinance must be used inside FinanceProvider"
    );
  }

  return context;
}
