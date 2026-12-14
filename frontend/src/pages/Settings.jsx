import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useFinance } from "../context/FinanceContext";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import {
  translateLifestyleField,
  translatePersonaField,
  translatePersonaName,
  translatePersonaTrait,
  translatePersonaWidget,
} from "../utils/localeFormat";
import API from "../services/api";
import AppShell from "../components/AppShell";
import ConfirmModal from "../components/ConfirmModal";

import {
  Bell,
  User,
  Globe,
  ShieldCheck,
  Save,
  RotateCcw,
  LogOut,
  Sparkles,
  Brain,
  ArrowRight,
  Sliders,
} from "lucide-react";

const defaultPreferences = {
  currency: "USD",
  theme: "dark",
  lifestyleMode: "individual",
  notifications: true,
  budgetAlerts: true,
  goalAlerts: true,
};

function SettingToggle({ checked, onChange, ariaLabel }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      className={`tek-setting-toggle ${checked ? "enabled" : ""}`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );
}

function Settings() {
  const navigate = useNavigate();
  const {
    currency,
    lifestyleMode,
    lifestyleConfig,
    curatedProfile,
    preferences: contextPreferences,
    updatePreferencesState,
    reloadFinanceData,
    showToast,
  } = useFinance();
  const { logout, user, updateUser } = useAuth();
  const { language, setLanguage, t, translateFor } = useLanguage();
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const [profile, setProfile] = useState(() => ({
    name: user?.name || "",
    email: user?.email || "",
  }));

  const [preferences, setPreferences] = useState(() => ({
    ...defaultPreferences,
    ...contextPreferences,
    currency,
    lifestyleMode,
  }));

  const [savedMessage, setSavedMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingSection, setSavingSection] = useState(null); // "profile" | "currency" | "notifications" | "reset" | null
  const [confirmAction, setConfirmAction] = useState(null);

  const isBusy = savingSection !== null;

  useEffect(() => {
    let cancelled = false;

    const loadSettings = async () => {
      try {
        const [profileResponse, preferencesResponse] = await Promise.all([
          API.get("/settings/profile"),
          API.get("/settings/preferences"),
        ]);

        if (cancelled) return;

        if (profileResponse.data.success && profileResponse.data.profile) {
          setProfile({
            name: profileResponse.data.profile.name || "",
            email: profileResponse.data.profile.email || "",
          });
        }

        if (
          preferencesResponse.data.success &&
          preferencesResponse.data.preferences
        ) {
          const p = preferencesResponse.data.preferences;
          const databasePreferences = {
            currency: p.currency,
            theme: "dark",
            lifestyleMode: p.lifestyle_mode || "individual",
            notifications: p.notifications,
            budgetAlerts: p.budget_alerts,
            goalAlerts: p.goal_alerts,
            curatedProfile: p.curated_profile || null,
            surveyCompleted: Boolean(p.survey_completed),
            language: p.language || "en-IN",
          };

          setPreferences(databasePreferences);
          updatePreferencesState(databasePreferences);
        }
      } catch (error) {
        console.error("Could not load settings:", error);
        if (!cancelled) {
          setErrorMessage(tRef.current("settings.messages.loadCachedError"));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    loadSettings();

    return () => {
      cancelled = true;
    };
  }, [updatePreferencesState]);

  const updateProfile = (key, value) => {
    setProfile((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSavedMessage("");
    setErrorMessage("");
  };

  const updatePreference = (key, value) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSavedMessage("");
    setErrorMessage("");
  };

  const saveProfile = async (e) => {
    if (e) e.preventDefault();
    setSavedMessage("");
    setErrorMessage("");

    if (!profile.name.trim() || !profile.email.trim()) {
      setErrorMessage(t("settings.messages.profileValidation"));
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(profile.email.trim())) {
      setErrorMessage(t("settings.messages.emailValidation"));
      return;
    }

    const updatedProfile = {
      name: profile.name.trim(),
      email: profile.email.trim().toLowerCase(),
    };

    setSavingSection("profile");
    try {
      const profileResponse = await API.put("/settings/profile", updatedProfile);
      if (!profileResponse.data.success) {
        throw new Error("Profile could not be saved.");
      }

      const savedProfile = profileResponse.data.profile || updatedProfile;
      setProfile(savedProfile);
      updateUser(savedProfile, profileResponse.data.token);

      setSavedMessage(t("settings.messages.profileUpdated"));
      showToast(t("toasts.profileSaved"), "success");
    } catch (error) {
      console.error("Profile save failed:", error);
      setErrorMessage(
        error.response?.data?.message || t("settings.messages.profileSaveError")
      );
    } finally {
      setSavingSection(null);
    }
  };

  const saveCurrency = async () => {
    setSavedMessage("");
    setErrorMessage("");

    const nextCurrency = preferences.currency || currency;
    setSavingSection("currency");
    try {
      const res = await API.put("/settings/preferences", {
        currency: nextCurrency,
        theme: "dark",
        lifestyleMode,
        notifications: contextPreferences?.notifications ?? preferences.notifications,
        budgetAlerts: contextPreferences?.budgetAlerts ?? preferences.budgetAlerts,
        goalAlerts: contextPreferences?.goalAlerts ?? preferences.goalAlerts,
        weeklyReport: false,
        language,
      });

      if (!res.data?.success) {
        throw new Error("Currency could not be updated.");
      }

      updatePreferencesState({
        ...contextPreferences,
        currency: nextCurrency,
        theme: "dark",
        lifestyleMode,
        language,
      });

      if (res.data?.currencyConverted) {
        await reloadFinanceData();
        setSavedMessage(
          t("settings.messages.currencyConverted", { currency: nextCurrency })
        );
        showToast(
          t("toasts.currencyConverted", { currency: nextCurrency }),
          "success"
        );
      } else {
        setSavedMessage(t("settings.messages.currencySaved"));
        showToast(t("toasts.currencySaved"), "success");
      }
    } catch (error) {
      console.error("Currency save failed:", error);
      setErrorMessage(
        error.response?.data?.message || t("settings.messages.currencyError")
      );
    } finally {
      setSavingSection(null);
    }
  };

  const saveNotifications = async () => {
    setSavedMessage("");
    setErrorMessage("");

    setSavingSection("notifications");
    try {
      const res = await API.put("/settings/preferences", {
        currency,
        theme: "dark",
        lifestyleMode,
        notifications: preferences.notifications,
        budgetAlerts: preferences.budgetAlerts,
        goalAlerts: preferences.goalAlerts,
        weeklyReport: false,
        language,
      });

      if (!res.data?.success) {
        throw new Error("Notification preferences could not be saved.");
      }

      updatePreferencesState({
        ...contextPreferences,
        currency,
        theme: "dark",
        lifestyleMode,
        notifications: preferences.notifications,
        budgetAlerts: preferences.budgetAlerts,
        goalAlerts: preferences.goalAlerts,
        language,
      });

      setSavedMessage(t("settings.messages.notificationsSaved"));
      showToast(t("toasts.notificationsSaved"), "success");
    } catch (error) {
      console.error("Notifications save failed:", error);
      setErrorMessage(
        error.response?.data?.message ||
          t("settings.messages.notificationsError")
      );
    } finally {
      setSavingSection(null);
    }
  };

  const executeResetSettings = async () => {
    setSavingSection("reset");
    setSavedMessage("");
    setErrorMessage("");

    try {
      const preferencesResponse = await API.put("/settings/preferences", {
        currency: defaultPreferences.currency,
        theme: "dark",
        lifestyleMode: defaultPreferences.lifestyleMode,
        notifications: defaultPreferences.notifications,
        budgetAlerts: defaultPreferences.budgetAlerts,
        goalAlerts: defaultPreferences.goalAlerts,
        weeklyReport: false,
        language,
      });

      if (!preferencesResponse.data.success) {
        throw new Error("Could not reset preferences.");
      }

      setPreferences({ ...defaultPreferences, language });
      updatePreferencesState({
        ...defaultPreferences,
        language,
        curatedProfile,
      });
      if (preferencesResponse.data.currencyConverted) {
        await reloadFinanceData();
      }

      setSavedMessage(t("settings.messages.defaultsRestored"));
      showToast(t("toasts.defaultsRestored"), "success");
    } catch (error) {
      console.error("Settings reset failed:", error);
      setErrorMessage(
        error.response?.data?.message || t("settings.messages.resetError")
      );
    } finally {
      setSavingSection(null);
      setConfirmAction(null);
    }
  };

  const executeLogout = () => {
    setConfirmAction(null);
    logout();

    localStorage.removeItem("lifeledger-transactions");
    localStorage.removeItem("lifeledger-budgets");
    localStorage.removeItem("lifeledger-goals");
    localStorage.removeItem("lifeledger-profile");
    localStorage.removeItem("lifeledger-preferences");

    navigate("/login", { replace: true });
  };

  const accentColor = curatedProfile?.accentColor || lifestyleConfig.accentColor;
  const curatedArchetypeId = curatedProfile?.archetypeId || lifestyleMode;
  const displayProfileTitle = curatedProfile?.archetypeName
    ? translatePersonaName(
        curatedProfile.archetypeId || curatedProfile.archetypeName,
        t,
        curatedProfile.archetypeName
      )
    : translateLifestyleField(lifestyleMode, "label", t, lifestyleConfig.label);
  const displayProfileTagline = curatedProfile
    ? translatePersonaField(
        curatedArchetypeId,
        "tagline",
        t,
        curatedProfile.tagline || t("settings.mlDefaultTagline")
      )
    : t("settings.mlDefaultTagline");

  return (
    <AppShell
      activePage="Settings"
      title={t("settings.title")}
      subtitle={t("settings.subtitle")}
      pageClassName="tek-settings"
    >
      {savedMessage && (
        <div className="tek-settings-message">
          <ShieldCheck size={17} />
          {savedMessage}
        </div>
      )}

      {errorMessage && (
        <div className="tek-settings-message tek-settings-message-error">
          <ShieldCheck size={17} />
          {errorMessage}
        </div>
      )}

      {/* ML-CURATED FINANCIAL DNA PROFILE */}
      <section className="tek-settings-panel bento-ml-profile-panel">
        <div className="bento-ml-profile-top">
          <div className="tek-settings-panel-heading" style={{ marginBottom: 0 }}>
            <span
              className="tek-settings-panel-icon"
              style={{ color: accentColor, borderColor: `${accentColor}44` }}
            >
              <Brain size={19} />
            </span>

            <div>
              <span className="bento-ml-badge" style={{ color: accentColor }}>
                <Sparkles size={13} />
                {curatedProfile?.confidence
                  ? t("settings.mlCuratedMatch", {
                      percent: curatedProfile.confidence,
                    })
                  : t("settings.personalizedWorkspace")}
              </span>
              <h2>{displayProfileTitle}</h2>
              <p>{displayProfileTagline}</p>
            </div>
          </div>

          <button
            type="button"
            className="bento-accent-btn"
            onClick={() => navigate("/onboarding")}
          >
            {curatedProfile
              ? t("settings.retakeDnaQuiz")
              : t("settings.takeDnaQuiz")}{" "}
            <ArrowRight size={15} />
          </button>
        </div>

        {curatedProfile?.topTraits?.length > 0 && (
          <div className="bento-ml-traits-grid">
            {curatedProfile.topTraits.map((trait) => (
              <div key={trait.key} className="bento-ml-trait-card">
                <div className="survey-trait-top">
                  <span>{translatePersonaTrait(trait.key, t, trait.label)}</span>
                  <strong className="ll-tabular">{trait.score}%</strong>
                </div>
                <div className="bento-bar-track">
                  <div
                    className="bento-bar-fill"
                    style={{ width: `${trait.score}%`, background: accentColor }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {curatedProfile && (
          <div className="bento-ml-meta-row">
            <span>
              <Sliders size={14} /> {t("settings.activeDashboardWidget")}{" "}
              <strong>
                {translatePersonaWidget(
                  curatedProfile.focusWidgetId,
                  t,
                  curatedProfile.focusWidgetLabel
                )}
              </strong>
            </span>
            {curatedProfile.secondaryArchetype && (
              <span>
                {t("settings.secondaryTendency")}{" "}
                <strong>
                  {translatePersonaName(
                    curatedProfile.secondaryArchetype,
                    t,
                    curatedProfile.secondaryArchetype
                  )}
                </strong>
              </span>
            )}
          </div>
        )}
      </section>

      <section className="tek-settings-layout">
        <div className="tek-settings-main">
          <form className="tek-settings-panel" onSubmit={saveProfile}>
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <User size={19} />
              </span>

              <div>
                <h2>{t("settings.profile")}</h2>
                <p>{t("settings.profileSubtitle")}</p>
              </div>
            </div>

            <label>{t("settings.name")}</label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => updateProfile("name", e.target.value)}
              placeholder={t("settings.namePlaceholder")}
              disabled={savingSection === "profile" || loading}
            />

            <label>{t("settings.email")}</label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => updateProfile("email", e.target.value)}
              placeholder={t("settings.emailPlaceholder")}
              disabled={savingSection === "profile" || loading}
            />

            <div className="tek-panel-save-row">
              <button
                type="submit"
                className="tek-panel-save-btn"
                disabled={isBusy || loading}
              >
                <Save size={15} />
                {savingSection === "profile"
                  ? t("common.saving")
                  : t("settings.saveProfile")}
              </button>
            </div>
          </form>

          <div className="tek-settings-panel">
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <Globe size={19} />
              </span>

              <div>
                <h2>{t("settings.regionalTitle")}</h2>
                <p>{t("settings.regionalSubtitle")}</p>
              </div>
            </div>

            <label>{t("settings.currency")}</label>
            <select
              value={preferences.currency || currency}
              onChange={(e) => updatePreference("currency", e.target.value)}
              disabled={savingSection === "currency" || loading}
            >
              <option value="USD">{t("settings.currencies.USD")}</option>
              <option value="INR">{t("settings.currencies.INR")}</option>
              <option value="EUR">{t("settings.currencies.EUR")}</option>
              <option value="GBP">{t("settings.currencies.GBP")}</option>
            </select>

            <label style={{ marginTop: 18 }}>{t("settings.language")}</label>
            <select
              value={language}
              onChange={(e) => {
                const lang = e.target.value;
                setLanguage(lang);
                const langLabel =
                  lang === "te-IN"
                    ? "తెలుగు"
                    : lang === "hi-IN"
                      ? "हिन्दी"
                      : "English";
                showToast(
                  translateFor(lang, "settings.messages.languageChanged", {
                    language: langLabel,
                  }),
                  "success"
                );
              }}
              disabled={loading}
            >
              <option value="en-IN">{t("settings.languages.en-IN")}</option>
              <option value="te-IN">{t("settings.languages.te-IN")}</option>
              <option value="hi-IN">{t("settings.languages.hi-IN")}</option>
            </select>

            <div className="tek-panel-save-row">
              <button
                type="button"
                className="tek-panel-save-btn"
                onClick={saveCurrency}
                disabled={isBusy || loading}
              >
                <Save size={15} />
                {savingSection === "currency"
                  ? t("settings.converting")
                  : t("settings.saveCurrency")}
              </button>
            </div>
          </div>
        </div>

        <div className="tek-settings-side">
          <div className="tek-settings-panel">
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <Bell size={19} />
              </span>

              <div>
                <h2>{t("settings.notificationsTitle")}</h2>
                <p>{t("settings.notificationsSubtitle")}</p>
              </div>
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>{t("settings.allNotifications")}</strong>
                <span>{t("settings.allNotificationsDesc")}</span>
              </div>

              <SettingToggle
                checked={preferences.notifications}
                onChange={(value) => updatePreference("notifications", value)}
                ariaLabel={t("settings.allNotifications")}
              />
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>{t("settings.budgetAlerts")}</strong>
                <span>{t("settings.budgetAlertsDesc")}</span>
              </div>

              <SettingToggle
                checked={preferences.budgetAlerts}
                onChange={(value) => updatePreference("budgetAlerts", value)}
                ariaLabel={t("settings.budgetAlerts")}
              />
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>{t("settings.goalReminders")}</strong>
                <span>{t("settings.goalRemindersDesc")}</span>
              </div>

              <SettingToggle
                checked={preferences.goalAlerts}
                onChange={(value) => updatePreference("goalAlerts", value)}
                ariaLabel={t("settings.goalReminders")}
              />
            </div>

            <div className="tek-panel-save-row">
              <button
                type="button"
                className="tek-panel-save-btn"
                onClick={saveNotifications}
                disabled={isBusy || loading}
              >
                <Save size={15} />
                {savingSection === "notifications"
                  ? t("common.saving")
                  : t("settings.saveNotifications")}
              </button>
            </div>
          </div>

          <div className="tek-settings-panel">
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <ShieldCheck size={19} />
              </span>

              <div>
                <h2>{t("settings.accountPreferencesTitle")}</h2>
                <p>{user?.name || t("settings.signedInAccount")}</p>
              </div>
            </div>

            <button
              type="button"
              className="tek-settings-reset"
              onClick={() => setConfirmAction("reset")}
              disabled={isBusy}
              style={{ marginBottom: 12 }}
            >
              <RotateCcw size={16} />
              {t("settings.restoreDefaults")}
            </button>

            <button
              type="button"
              className="tek-settings-logout"
              onClick={() => setConfirmAction("logout")}
            >
              <LogOut size={17} />
              {t("settings.logout")}
            </button>
          </div>
        </div>
      </section>

      <ConfirmModal
        open={confirmAction === "reset"}
        title={t("settings.resetModalTitle")}
        message={t("settings.resetModalMessage")}
        confirmLabel={t("settings.resetConfirm")}
        loading={savingSection === "reset"}
        onConfirm={executeResetSettings}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction === "logout"}
        title={t("settings.logoutModalTitle")}
        message={t("settings.logoutModalMessage")}
        confirmLabel={t("settings.logoutConfirm")}
        danger
        onConfirm={executeLogout}
        onCancel={() => setConfirmAction(null)}
      />
    </AppShell>
  );
}

export default Settings;
