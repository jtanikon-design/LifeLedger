import { createContext, useContext, useState, useEffect, useRef } from "react";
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
const LEGACY_GLOBAL_LANGUAGE_KEY = "lifeledger-language";

function isSupportedLanguage(lang) {
  return typeof lang === "string" && Object.prototype.hasOwnProperty.call(dictionaries, lang);
}

function getUserLanguageStorageKey(userId) {
  return `lifeledger-user-${userId}-language`;
}

function readUserCachedLanguage(userId) {
  if (!userId) return null;
  try {
    const saved = localStorage.getItem(getUserLanguageStorageKey(userId));
    return isSupportedLanguage(saved) ? saved : null;
  } catch {
    return null;
  }
}

function getBootLanguageState() {
  try {
    const token = localStorage.getItem("lifeledger-token");
    const rawUser = localStorage.getItem("lifeledger-user");
    if (token && rawUser) {
      const parsedUser = JSON.parse(rawUser);
      const bootUserId = parsedUser?.id || null;
      if (bootUserId) {
        const userSaved = readUserCachedLanguage(bootUserId);
        if (userSaved) {
          return { ownerId: bootUserId, language: userSaved };
        }
      }
    }
  } catch {
    // ignore storage errors
  }
  return { ownerId: null, language: DEFAULT_LANGUAGE };
}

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
  const { user, loading: authLoading } = useAuth();
  const userId = user?.id || null;

  const [langState, setLangState] = useState(getBootLanguageState);
  const [hydratedUserId, setHydratedUserId] = useState(null);
  const selectionVersionRef = useRef(0);

  // Derive active language strictly scoped to the current account so a previous
  // user's preference can never leak across logout or account switch.
  const language = (() => {
    if (authLoading && !userId) {
      return isSupportedLanguage(langState.language)
        ? langState.language
        : DEFAULT_LANGUAGE;
    }

    if (!userId) {
      if (langState.ownerId === null && isSupportedLanguage(langState.language)) {
        return langState.language;
      }
      return DEFAULT_LANGUAGE;
    }

    if (langState.ownerId === userId && isSupportedLanguage(langState.language)) {
      return langState.language;
    }

    return readUserCachedLanguage(userId) || DEFAULT_LANGUAGE;
  })();

  const isHydrating = Boolean(userId) && hydratedUserId !== userId;

  // Synchronize <html lang="..."> whenever the active language changes
  useEffect(() => {
    if (typeof document === "undefined" || !document.documentElement) {
      return undefined;
    }
    document.documentElement.lang = language;
    return () => {
      if (typeof document !== "undefined" && document.documentElement) {
        document.documentElement.lang = DEFAULT_LANGUAGE;
      }
    };
  }, [language]);

  // Fetch authoritative saved language from backend preferences on login/account switch
  useEffect(() => {
    let cancelled = false;

    if (!userId) {
      return undefined;
    }

    const fetchVersion = selectionVersionRef.current;

    const fetchUserPreferences = async () => {
      try {
        const res = await API.get("/settings/preferences");
        if (cancelled || selectionVersionRef.current !== fetchVersion) return;

        const serverLang = res.data?.preferences?.language;
        const resolvedLang = isSupportedLanguage(serverLang)
          ? serverLang
          : DEFAULT_LANGUAGE;

        setLangState({ ownerId: userId, language: resolvedLang });
        try {
          localStorage.setItem(getUserLanguageStorageKey(userId), resolvedLang);
          localStorage.removeItem(LEGACY_GLOBAL_LANGUAGE_KEY);
        } catch {
          // ignore storage errors
        }
      } catch (err) {
        console.error("Failed to load language preference:", err);
      } finally {
        if (!cancelled) {
          setHydratedUserId(userId);
        }
      }
    };

    fetchUserPreferences();

    return () => {
      cancelled = true;
    };
  }, [userId]);

  const setLanguage = async (lang) => {
    if (!isSupportedLanguage(lang)) return;

    selectionVersionRef.current += 1;
    setLangState({ ownerId: userId, language: lang });

    try {
      if (userId) {
        localStorage.setItem(getUserLanguageStorageKey(userId), lang);
        localStorage.removeItem(LEGACY_GLOBAL_LANGUAGE_KEY);

        const prefRes = await API.get("/settings/preferences").catch(() => null);
        if (prefRes?.data?.success && prefRes.data.preferences) {
          const current = prefRes.data.preferences;
          await API.put("/settings/preferences", {
            currency: current.currency || "USD",
            theme: current.theme || "dark",
            lifestyleMode: current.lifestyle_mode || current.lifestyleMode || "individual",
            notifications: current.notifications ?? true,
            budgetAlerts: current.budget_alerts ?? current.budgetAlerts ?? true,
            goalAlerts: current.goal_alerts ?? current.goalAlerts ?? true,
            weeklyReport: current.weekly_report ?? current.weeklyReport ?? false,
            language: lang,
          });
        }
      }
    } catch (err) {
      console.error("Failed to persist language preference:", err);
    }
  };

  const translateFor = (targetLang, path, replacements = {}) => {
    const resolvedLang = isSupportedLanguage(targetLang)
      ? targetLang
      : DEFAULT_LANGUAGE;
    const targetDict = dictionaries[resolvedLang] || dictionaries[DEFAULT_LANGUAGE];
    let translation = getNestedValue(targetDict, path);

    if (translation === null && resolvedLang !== DEFAULT_LANGUAGE) {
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

  const t = (path, replacements = {}) => translateFor(language, path, replacements);

  const value = {
    language,
    setLanguage,
    t,
    translateFor,
    locale: language,
    isHydrating,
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
