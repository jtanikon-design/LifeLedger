import { createContext, useContext, useState, useEffect } from "react";
import API from "../services/api";
import { useAuth } from "./AuthContext";
import enIN from "../i18n/en-IN.json";
import teIN from "../i18n/te-IN.json";
import hiIN from "../i18n/hi-IN.json";

const LanguageContext = createContext(null);

const dictionaries = {
  "en-IN": enIN,
  "te-IN": teIN,
  "hi-IN": hiIN,
};

const DEFAULT_LANGUAGE = "en-IN";

function getNestedValue(obj, path) {
  const keys = path.split(".");
  let current = obj;
  for (const key of keys) {
    if (current && typeof current === "object" && key in current) {
      current = current[key];
    } else {
      return null;
    }
  }
  return typeof current === "string" ? current : null;
}

export function LanguageProvider({ children }) {
  const { user } = useAuth();
  const userId = user?.id;

  const [language, setLanguageState] = useState(() => {
    try {
      if (userId) {
        const userSaved = localStorage.getItem(`lifeledger-user-${userId}-language`);
        if (userSaved && dictionaries[userSaved]) return userSaved;
      }
      const saved = localStorage.getItem("lifeledger-language");
      if (saved && dictionaries[saved]) {
        return saved;
      }
    } catch {
      // ignore
    }
    return DEFAULT_LANGUAGE;
  });

  // Fetch saved language from backend preferences when user changes or logs in
  useEffect(() => {
    let cancelled = false;

    if (!userId) {
      return;
    }

    const fetchUserPreferences = async () => {
      try {
        const res = await API.get("/settings/preferences");
        if (cancelled) return;
        if (res.data?.success && res.data.preferences?.language) {
          const serverLang = res.data.preferences.language;
          if (dictionaries[serverLang]) {
            setLanguageState(serverLang);
            localStorage.setItem(`lifeledger-user-${userId}-language`, serverLang);
            localStorage.setItem("lifeledger-language", serverLang);
          }
        }
      } catch (err) {
        console.error("Failed to load language preference:", err);
      }
    };

    fetchUserPreferences();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setLanguage = async (lang) => {
    if (!dictionaries[lang]) return;
    setLanguageState(lang);

    try {
      if (userId) {
        localStorage.setItem(`lifeledger-user-${userId}-language`, lang);
      }
      localStorage.setItem("lifeledger-language", lang);

      if (userId) {
        const prefRes = await API.get("/settings/preferences").catch(() => null);
        const current = prefRes?.data?.preferences || {};

        await API.put("/settings/preferences", {
          currency: current.currency || "INR",
          theme: current.theme || "dark",
          lifestyleMode: current.lifestyle_mode || current.lifestyleMode || "individual",
          notifications: current.notifications ?? true,
          budgetAlerts: current.budget_alerts ?? current.budgetAlerts ?? true,
          goalAlerts: current.goal_alerts ?? current.goalAlerts ?? true,
          weeklyReport: current.weekly_report ?? current.weeklyReport ?? false,
          language: lang,
        });
      }
    } catch (err) {
      console.error("Failed to persist language preference:", err);
    }
  };

  const t = (path, replacements = {}) => {
    const currentDict = dictionaries[language] || dictionaries[DEFAULT_LANGUAGE];
    let translation = getNestedValue(currentDict, path);

    if (translation === null && language !== DEFAULT_LANGUAGE) {
      translation = getNestedValue(dictionaries[DEFAULT_LANGUAGE], path);
    }

    if (translation === null) {
      return path;
    }

    if (replacements && typeof replacements === "object") {
      return Object.keys(replacements).reduce((str, key) => {
        const val = replacements[key];
        return str.replace(new RegExp(`{{${key}}}`, "g"), val ?? "");
      }, translation);
    }

    return translation;
  };

  const value = {
    language,
    setLanguage,
    t,
    locale: language,
  };

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error("useLanguage must be used inside a LanguageProvider");
  }
  return context;
}
