import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import API from "../services/api";
import { useAuth } from "./AuthContext";
import { useLanguage } from "./LanguageContext";
import { getLifestyleConfig, LIFESTYLE_LIST } from "../config/lifestyles";
import {
  translateLifestyleField,
  translatePersonaField,
} from "../utils/localeFormat";

const FinanceContext = createContext(null);

const initialTransactions = [];
const initialBudgets = [];

const defaultPreferences = {
  currency: "INR",
  theme: "dark",
  lifestyleMode: "individual",
  notifications: true,
  budgetAlerts: true,
  goalAlerts: true,
  curatedProfile: null,
  surveyCompleted: false,
  language: "en-IN",
};

const currencyLocales = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
};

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
    category: goal.category || "Savings",
    target: Number(goal.target) || 0,
    saved: Number(goal.saved) || 0,
    deadline: goal.deadline || "",
    color: goal.color || "",
  };
}

function normalizeDatabasePreferences(raw) {
  if (!raw || typeof raw !== "object") return { ...defaultPreferences };

  const rawMode = raw.lifestyle_mode || raw.lifestyleMode || "individual";
  const lifestyleMode = LIFESTYLE_LIST.includes(rawMode)
    ? rawMode
    : "individual";

  return {
    currency: raw.currency || "INR",
    theme: "dark",
    lifestyleMode,
    notifications: raw.notifications !== undefined ? Boolean(raw.notifications) : true,
    budgetAlerts:
      raw.budget_alerts !== undefined
        ? Boolean(raw.budget_alerts)
        : raw.budgetAlerts !== undefined
          ? Boolean(raw.budgetAlerts)
          : true,
    goalAlerts:
      raw.goal_alerts !== undefined
        ? Boolean(raw.goal_alerts)
        : raw.goalAlerts !== undefined
          ? Boolean(raw.goalAlerts)
          : true,
    curatedProfile: raw.curated_profile ?? raw.curatedProfile ?? null,
    surveyCompleted:
      raw.survey_completed !== undefined
        ? Boolean(raw.survey_completed)
        : raw.surveyCompleted !== undefined
          ? Boolean(raw.surveyCompleted)
          : false,
    language: raw.language || "en-IN",
  };
}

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
  const { language: activeLanguage, isHydrating: isLanguageHydrating, t } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);
  const userId = user?.id;

  const storagePrefix = `lifeledger-user-${userId}`;
  const transactionStorageKey = `${storagePrefix}-transactions`;
  const budgetStorageKey = `${storagePrefix}-budgets`;
  const goalStorageKey = `${storagePrefix}-goals`;
  const preferencesStorageKey = `${storagePrefix}-preferences`;

  const [transactions, setTransactions] = useState(() => {
    const saved = loadData(transactionStorageKey, initialTransactions);
    return Array.isArray(saved) ? saved : initialTransactions;
  });

  const [budgets, setBudgets] = useState(() =>
    normalizeBudgets(loadData(budgetStorageKey, initialBudgets))
  );

  const [goals, setGoals] = useState(() => {
    const saved = loadData(goalStorageKey, []);
    return Array.isArray(saved) ? saved : [];
  });

  const [preferences, setPreferences] = useState(() =>
    normalizeDatabasePreferences(loadData(preferencesStorageKey, defaultPreferences))
  );

  const [syncState, setSyncState] = useState("loading");
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const currency = preferences.currency || "INR";
  const theme = "dark";
  const lifestyleMode = preferences.lifestyleMode || "individual";
  const lifestyleConfig = getLifestyleConfig(lifestyleMode);
  const curatedProfile = preferences.curatedProfile || null;
  const surveyCompleted = Boolean(preferences.surveyCompleted);

  const showToast = useCallback((message, type = "info") => {
    if (!message) return;

    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }

    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Apply theme & lifestyle globally to document root
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-lifestyle", lifestyleMode);
  }, [lifestyleMode]);

  const setCurrency = useCallback((nextCurrency) => {
    setPreferences((previous) => ({
      ...previous,
      currency: nextCurrency || "INR",
    }));
  }, []);

  const setTheme = useCallback((nextTheme) => {
    setPreferences((previous) => ({
      ...previous,
      theme: nextTheme === "light" ? "light" : "dark",
    }));
  }, []);

  const preferencesRef = useRef(preferences);
  useEffect(() => {
    preferencesRef.current = preferences;
  }, [preferences]);

  const setLifestyleMode = useCallback(
    async (nextMode, persist = true) => {
      const safeMode = LIFESTYLE_LIST.includes(nextMode)
        ? nextMode
        : "individual";
      const nextPreferences = {
        ...preferencesRef.current,
        lifestyleMode: safeMode,
      };

      setPreferences(nextPreferences);

      if (persist && userId) {
        try {
          const payload = {
            currency: nextPreferences.currency,
            theme: nextPreferences.theme,
            lifestyleMode: safeMode,
            notifications: nextPreferences.notifications,
            budgetAlerts: nextPreferences.budgetAlerts,
            goalAlerts: nextPreferences.goalAlerts,
            weeklyReport: nextPreferences.weeklyReport,
          };
          if (!isLanguageHydrating && activeLanguage) {
            payload.language = activeLanguage;
          }
          const response = await API.put("/settings/preferences", payload);
          if (response.data?.preferences) {
            setPreferences(
              normalizeDatabasePreferences(response.data.preferences)
            );
          }
          const localizedMode = translateLifestyleField(
            safeMode,
            "label",
            t,
            getLifestyleConfig(safeMode).label
          );
          showToast(
            t("toasts.lifestyleSwitched", { mode: localizedMode }),
            "success"
          );
        } catch (error) {
          console.error("Could not persist lifestyle mode:", error);
          showToast(t("toasts.lifestyleLocalOnly"), "info");
        }
      }
    },
    [userId, showToast, activeLanguage, isLanguageHydrating, t]
  );

  const updatePreferencesState = useCallback((nextPreferences) => {
    setPreferences((previous) => ({
      ...previous,
      ...normalizeDatabasePreferences({ ...previous, ...nextPreferences }),
    }));
  }, []);

  const reloadFinanceData = useCallback(async () => {
    if (!userId) return;
    try {
      const [txRes, budRes, goalRes, prefRes] = await Promise.all([
        API.get("/transactions"),
        API.get("/budgets"),
        API.get("/goals"),
        API.get("/settings/preferences").catch(() => ({ data: { success: false } })),
      ]);

      setTransactions(txRes.data.transactions || []);
      setBudgets((budRes.data.budgets || []).map(normalizeDatabaseBudget));
      setGoals((goalRes.data.goals || []).map(normalizeDatabaseGoal));

      if (prefRes.data?.success && prefRes.data.preferences) {
        setPreferences(normalizeDatabasePreferences(prefRes.data.preferences));
      }
    } catch (error) {
      console.error("Finance reload failed:", error);
    }
  }, [userId]);

  const submitSurvey = useCallback(
    async ({ answers = {}, currency: nextCurrency, language: nextLanguage, skip = false } = {}) => {
      try {
        const payload = {
          answers,
          currency: nextCurrency,
          skip,
        };
        if (nextLanguage) {
          payload.language = nextLanguage;
        } else if (!isLanguageHydrating && activeLanguage) {
          payload.language = activeLanguage;
        }

        const response = await API.post("/settings/survey", payload);

        if (response.data?.preferences) {
          setPreferences(
            normalizeDatabasePreferences(response.data.preferences)
          );
        }

        if (response.data?.currencyConverted) {
          await reloadFinanceData();
        }

        if (!skip && response.data?.curatedProfile) {
          const localizedArchetype = translatePersonaField(
            response.data.curatedProfile.lifestyleMode,
            "name",
            t,
            response.data.curatedProfile.archetypeName
          );
          showToast(
            t("toasts.workspaceCurated", { archetype: localizedArchetype }),
            "success"
          );
        }

        return response.data;
      } catch (error) {
        console.error("Survey analysis failed:", error);
        showToast(
          error.response?.data?.message || t("toasts.surveyFailed"),
          "error"
        );
        return null;
      }
    },
    [showToast, reloadFinanceData, activeLanguage, isLanguageHydrating, t]
  );

  // Sync user's transactions, budgets, goals, and preferences from the database
  useEffect(() => {
    if (!userId) return;

    let cancelled = false;

    const syncFinanceData = async () => {
      try {
        const [
          transactionResponse,
          budgetResponse,
          goalResponse,
          preferencesResponse,
        ] = await Promise.all([
          API.get("/transactions"),
          API.get("/budgets"),
          API.get("/goals"),
          API.get("/settings/preferences").catch(() => ({ data: { success: false } })),
        ]);

        let serverTransactions = transactionResponse.data.transactions || [];
        let serverBudgets = budgetResponse.data.budgets || [];
        let serverGoals = goalResponse.data.goals || [];

        const ownerKey = "lifeledger-legacy-migration-owner";
        const oldMigrationFlags = [
          "lifeledger-transactions-migrated-to-api",
          "lifeledger-budgets-migrated-to-api",
          "lifeledger-goals-migrated-to-api",
        ];

        let migrationOwner = localStorage.getItem(ownerKey);

        if (!migrationOwner) {
          const oldMigrationAlreadyAttempted = oldMigrationFlags.some(
            (key) => localStorage.getItem(key) === "true"
          );

          migrationOwner = oldMigrationAlreadyAttempted
            ? "legacy-already-migrated"
            : `pending-${userId}`;

          localStorage.setItem(ownerKey, migrationOwner);
        }

        const currentUserOwnsLegacyData = migrationOwner === `pending-${userId}`;

        if (currentUserOwnsLegacyData) {
          const legacyTransactions = loadData("lifeledger-transactions", []);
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
              if (serverTransactions.some((saved) => sameTransaction(saved, transaction))) {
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

          const legacyBudgets = normalizeBudgets(loadData("lifeledger-budgets", []));
          for (const budget of legacyBudgets) {
            const valid =
              budget &&
              budget.name &&
              Number.isFinite(Number(budget.limit)) &&
              Number(budget.limit) > 0;

            if (!valid) continue;
            if (serverBudgets.some((saved) => sameBudget(saved, budget))) {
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

          const legacyGoals = loadData("lifeledger-goals", []);
          if (Array.isArray(legacyGoals)) {
            for (const goal of legacyGoals) {
              const valid =
                goal &&
                goal.name &&
                Number.isFinite(Number(goal.target)) &&
                Number(goal.target) > 0;

              if (!valid) continue;
              if (serverGoals.some((saved) => sameGoal(saved, goal))) {
                continue;
              }

              const response = await API.post("/goals", {
                name: goal.name,
                category: goal.category || "Savings",
                target: Number(goal.target),
                saved: Number(goal.saved) || 0,
                deadline: goal.deadline || "",
                color: goal.color || "",
              });
              serverGoals.push(response.data.goal);
            }
          }

          localStorage.setItem(ownerKey, String(userId));

          const [finalTransactions, finalBudgets, finalGoals] = await Promise.all([
            API.get("/transactions"),
            API.get("/budgets"),
            API.get("/goals"),
          ]);

          serverTransactions = finalTransactions.data.transactions || [];
          serverBudgets = finalBudgets.data.budgets || [];
          serverGoals = finalGoals.data.goals || [];
        }

        if (cancelled) return;

        setTransactions(serverTransactions);
        setBudgets(serverBudgets.map(normalizeDatabaseBudget));
        setGoals(serverGoals.map(normalizeDatabaseGoal));

        if (preferencesResponse.data?.success && preferencesResponse.data.preferences) {
          setPreferences(
            normalizeDatabasePreferences(preferencesResponse.data.preferences)
          );
        }

        setSyncState("synced");
      } catch (error) {
        console.error("Finance database sync failed:", error);

        if (!cancelled) {
          setSyncState("error");
          showToast(
            error.response?.data?.message || tRef.current("errors.dbSyncFailed"),
            "error"
          );
        }
      }
    };

    syncFinanceData();

    return () => {
      cancelled = true;
    };
  }, [userId, showToast]);

  // Persist private browser backups
  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(transactionStorageKey, JSON.stringify(transactions));
  }, [transactions, transactionStorageKey, userId]);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(budgetStorageKey, JSON.stringify(budgets));
  }, [budgets, budgetStorageKey, userId]);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(goalStorageKey, JSON.stringify(goals));
  }, [goals, goalStorageKey, userId]);

  useEffect(() => {
    if (!userId) return;
    localStorage.setItem(preferencesStorageKey, JSON.stringify(preferences));
  }, [preferences, preferencesStorageKey, userId]);

  const formatCurrency = useCallback(
    (amount) => {
      const locale = currencyLocales[currency] || "en-IN";
      return new Intl.NumberFormat(locale, {
        style: "currency",
        currency,
        maximumFractionDigits: 0,
      }).format(Number(amount) || 0);
    },
    [currency]
  );

  const ensureSynced = useCallback(() => {
    if (syncState !== "synced") {
      showToast(
        syncState === "loading"
          ? t("errors.waitForSync")
          : t("errors.syncRequired"),
        "error"
      );
      return false;
    }
    return true;
  }, [syncState, showToast, t]);

  // ADD TRANSACTION
  const addTransaction = async (transaction) => {
    if (!ensureSynced()) return null;

    try {
      const response = await API.post("/transactions", transaction);
      const savedTransaction = response.data.transaction;

      setTransactions((previous) => [savedTransaction, ...previous]);
      showToast(t("toasts.transactionAdded"), "success");
      return savedTransaction;
    } catch (error) {
      console.error("Could not add transaction:", error);
      showToast(
        error.response?.data?.message || t("toasts.transactionSaveFailed"),
        "error"
      );
      return null;
    }
  };

  // UPDATE TRANSACTION
  const updateTransaction = async (id, updatedTransaction) => {
    if (!ensureSynced()) return null;

    try {
      const response = await API.put(`/transactions/${id}`, updatedTransaction);
      const savedTransaction = response.data.transaction;

      setTransactions((previous) =>
        previous.map((item) =>
          String(item.id) === String(id) ? savedTransaction : item
        )
      );
      showToast(t("toasts.transactionUpdated"), "success");
      return savedTransaction;
    } catch (error) {
      console.error("Could not update transaction:", error);
      showToast(
        error.response?.data?.message || t("toasts.transactionUpdateFailed"),
        "error"
      );
      return null;
    }
  };

  // DELETE TRANSACTION
  const deleteTransaction = async (id) => {
    if (!ensureSynced()) return false;

    try {
      await API.delete(`/transactions/${id}`);
      setTransactions((previous) =>
        previous.filter((transaction) => transaction.id !== id)
      );
      showToast(t("toasts.transactionDeleted"), "success");
      return true;
    } catch (error) {
      console.error("Could not delete transaction:", error);
      showToast(
        error.response?.data?.message || t("toasts.transactionDeleteFailed"),
        "error"
      );
      return false;
    }
  };

  // BULK IMPORT TRANSACTIONS (CSV)
  const bulkImportTransactions = async (rows) => {
    if (!ensureSynced()) return null;

    try {
      const response = await API.post("/transactions/bulk", {
        rows,
      });

      const {
        transactions: updatedList,
        importedCount = 0,
        skippedDuplicates = 0,
      } = response.data;

      if (Array.isArray(updatedList)) {
        setTransactions(updatedList);
      }

      const importMsg =
        skippedDuplicates > 0
          ? t("toasts.csvImportedWithDuplicates", {
              count: importedCount,
              skipped: skippedDuplicates,
            })
          : importedCount === 1
            ? t("toasts.csvImportedSingular")
            : t("toasts.csvImported", { count: importedCount });
      showToast(importMsg, "success");

      return response.data;
    } catch (error) {
      console.error("Could not import transactions:", error);
      showToast(
        error.response?.data?.message || t("toasts.csvImportFailed"),
        "error"
      );
      return null;
    }
  };

  // ADD BUDGET
  const addBudget = async (budget) => {
    if (!ensureSynced()) return null;

    try {
      const response = await API.post("/budgets", {
        name: budget.name || budget.category || "Unnamed Budget",
        category: budget.category || "Overall",
        limit: Number(budget.limit),
        spent: Number(budget.spent) || 0,
      });

      const savedBudget = normalizeDatabaseBudget(response.data.budget);
      setBudgets((previous) => [...previous, savedBudget]);
      showToast(t("toasts.budgetCreated"), "success");
      return savedBudget;
    } catch (error) {
      console.error("Could not add budget:", error);
      showToast(
        error.response?.data?.message || t("toasts.budgetSaveFailed"),
        "error"
      );
      return null;
    }
  };

  // UPDATE BUDGET
  const updateBudget = async (id, updatedBudget) => {
    if (!ensureSynced()) return false;

    try {
      const currentBudget = budgets.find(
        (budget) => String(budget.id) === String(id)
      );
      if (!currentBudget) return false;

      const mergedBudget = { ...currentBudget, ...updatedBudget };

      const response = await API.put(`/budgets/${id}`, {
        name: mergedBudget.name,
        category: mergedBudget.category || "Overall",
        limit: Number(mergedBudget.limit),
        spent: Number(mergedBudget.spent) || 0,
      });

      const savedBudget = normalizeDatabaseBudget(response.data.budget);
      setBudgets((previous) =>
        previous.map((budget) =>
          String(budget.id) === String(id) ? savedBudget : budget
        )
      );
      showToast(t("toasts.budgetUpdated"), "success");
      return true;
    } catch (error) {
      console.error("Could not update budget:", error);
      showToast(
        error.response?.data?.message || t("toasts.budgetUpdateFailed"),
        "error"
      );
      return false;
    }
  };

  // DELETE BUDGET
  const deleteBudget = async (id) => {
    if (!ensureSynced()) return false;

    try {
      await API.delete(`/budgets/${id}`);
      setBudgets((previous) =>
        previous.filter((budget) => String(budget.id) !== String(id))
      );
      showToast(t("toasts.budgetDeleted"), "success");
      return true;
    } catch (error) {
      console.error("Could not delete budget:", error);
      showToast(
        error.response?.data?.message || t("toasts.budgetDeleteFailed"),
        "error"
      );
      return false;
    }
  };

  // ADD GOAL
  const addGoal = async (goal) => {
    if (!ensureSynced()) return null;

    try {
      const response = await API.post("/goals", {
        name: goal.name,
        category: goal.category || "Savings",
        target: Number(goal.target),
        saved: Number(goal.saved) || 0,
        deadline: goal.deadline || "",
        color: goal.color || "",
      });

      const savedGoal = normalizeDatabaseGoal(response.data.goal);
      setGoals((previous) => [...previous, savedGoal]);
      showToast(t("toasts.goalCreated"), "success");
      return savedGoal;
    } catch (error) {
      console.error("Could not add goal:", error);
      showToast(
        error.response?.data?.message || t("toasts.goalSaveFailed"),
        "error"
      );
      return null;
    }
  };

  // UPDATE GOAL
  const updateGoal = async (id, updatedGoal) => {
    if (!ensureSynced()) return false;

    try {
      const currentGoal = goals.find((goal) => String(goal.id) === String(id));
      if (!currentGoal) return false;

      const mergedGoal = { ...currentGoal, ...updatedGoal };

      const response = await API.put(`/goals/${id}`, {
        name: mergedGoal.name,
        category: mergedGoal.category || "Savings",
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
      showToast(t("toasts.goalUpdated"), "success");
      return true;
    } catch (error) {
      console.error("Could not update goal:", error);
      showToast(
        error.response?.data?.message || t("toasts.goalUpdateFailed"),
        "error"
      );
      return false;
    }
  };

  // DELETE GOAL
  const deleteGoal = async (id) => {
    if (!ensureSynced()) return false;

    try {
      await API.delete(`/goals/${id}`);
      setGoals((previous) =>
        previous.filter((goal) => String(goal.id) !== String(id))
      );
      showToast(t("toasts.goalDeleted"), "success");
      return true;
    } catch (error) {
      console.error("Could not delete goal:", error);
      showToast(
        error.response?.data?.message || t("toasts.goalDeleteFailed"),
        "error"
      );
      return false;
    }
  };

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
    updateTransaction,
    deleteTransaction,
    bulkImportTransactions,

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
    theme,
    setTheme,
    lifestyleMode,
    lifestyleConfig,
    curatedProfile,
    surveyCompleted,
    setLifestyleMode,
    submitSurvey,
    preferences,
    updatePreferencesState,
    reloadFinanceData,
    formatCurrency,
    syncState,
    showToast,
  };

  return (
    <FinanceContext.Provider value={value}>
      {children}
      {toast && (
        <div
          className={`tek-toast tek-toast-${toast.type}`}
          role="status"
          aria-live="polite"
        >
          <span>{toast.message}</span>
          <button
            type="button"
            className="tek-toast-close"
            aria-label={t("a11y.dismissNotification")}
            onClick={() => setToast(null)}
          >
            ×
          </button>
        </div>
      )}
    </FinanceContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useFinance() {
  const context = useContext(FinanceContext);

  if (!context) {
    throw new Error("useFinance must be used inside FinanceProvider");
  }

  return context;
}
