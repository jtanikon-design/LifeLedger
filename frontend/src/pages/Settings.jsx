import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useFinance } from "../context/FinanceContext";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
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

function SettingToggle({ checked, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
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
  const { language, setLanguage } = useLanguage();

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
          };

          setPreferences(databasePreferences);
          updatePreferencesState(databasePreferences);
        }
      } catch (error) {
        console.error("Could not load settings:", error);
        if (!cancelled) {
          setErrorMessage("Could not load latest settings. Showing cached values.");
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
      setErrorMessage("Please enter your name and email address.");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(profile.email.trim())) {
      setErrorMessage("Please enter a valid email address.");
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

      setSavedMessage("Profile updated successfully.");
      showToast("Profile saved.", "success");
    } catch (error) {
      console.error("Profile save failed:", error);
      setErrorMessage(
        error.response?.data?.message ||
          "Could not save profile. Please try again."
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
      });

      if (!res.data?.success) {
        throw new Error("Currency could not be updated.");
      }

      updatePreferencesState({
        ...contextPreferences,
        currency: nextCurrency,
        theme: "dark",
        lifestyleMode,
      });

      if (res.data?.currencyConverted) {
        await reloadFinanceData();
        setSavedMessage(`Display currency changed to ${nextCurrency} and all amounts converted.`);
        showToast(`Converted amounts to ${nextCurrency}.`, "success");
      } else {
        setSavedMessage("Display currency saved.");
        showToast("Display currency saved.", "success");
      }
    } catch (error) {
      console.error("Currency save failed:", error);
      setErrorMessage(
        error.response?.data?.message ||
          "Could not update display currency. Please try again."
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
      });

      setSavedMessage("Notification preferences saved.");
      showToast("Notification preferences saved.", "success");
    } catch (error) {
      console.error("Notifications save failed:", error);
      setErrorMessage(
        error.response?.data?.message ||
          "Could not save notification preferences. Please try again."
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
      });

      if (!preferencesResponse.data.success) {
        throw new Error("Could not reset preferences.");
      }

      setPreferences({ ...defaultPreferences });
      updatePreferencesState({
        ...defaultPreferences,
        curatedProfile,
      });
      if (preferencesResponse.data.currencyConverted) {
        await reloadFinanceData();
      }

      setSavedMessage("Default preferences restored.");
      showToast("Preferences restored to defaults.", "success");
    } catch (error) {
      console.error("Settings reset failed:", error);
      setErrorMessage(
        error.response?.data?.message ||
          "Could not reset settings. Please try again."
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

  return (
    <AppShell
      activePage="Settings"
      title="Settings"
      subtitle="Manage your curated financial profile, display currency, and alert preferences."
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
                  ? `ML Curated · ${curatedProfile.confidence}% match`
                  : "Personalized Workspace"}
              </span>
              <h2>{curatedProfile?.archetypeName || lifestyleConfig.label}</h2>
              <p>
                {curatedProfile?.tagline ||
                  "Take the 30-second Financial DNA Check so LifeLedger automatically tailors your dashboard widget, accent color, and categories."}
              </p>
            </div>
          </div>

          <button
            type="button"
            className="bento-accent-btn"
            onClick={() => navigate("/onboarding")}
          >
            {curatedProfile ? "Retake Financial DNA Quiz" : "Take Financial DNA Quiz"}{" "}
            <ArrowRight size={15} />
          </button>
        </div>

        {curatedProfile?.topTraits?.length > 0 && (
          <div className="bento-ml-traits-grid">
            {curatedProfile.topTraits.map((trait) => (
              <div key={trait.key} className="bento-ml-trait-card">
                <div className="survey-trait-top">
                  <span>{trait.label}</span>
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
              <Sliders size={14} /> Active dashboard widget:{" "}
              <strong>{curatedProfile.focusWidgetLabel}</strong>
            </span>
            {curatedProfile.secondaryArchetype && (
              <span>
                Secondary tendency:{" "}
                <strong>{curatedProfile.secondaryArchetype}</strong>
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
                <h2>Profile configuration</h2>
                <p>Manage your personal account information</p>
              </div>
            </div>

            <label>DISPLAY NAME</label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => updateProfile("name", e.target.value)}
              placeholder="Enter your name"
              disabled={savingSection === "profile" || loading}
            />

            <label>EMAIL ADDRESS</label>
            <input
              type="email"
              value={profile.email}
              onChange={(e) => updateProfile("email", e.target.value)}
              placeholder="Enter your email"
              disabled={savingSection === "profile" || loading}
            />

            <div className="tek-panel-save-row">
              <button
                type="submit"
                className="tek-panel-save-btn"
                disabled={isBusy || loading}
              >
                <Save size={15} />
                {savingSection === "profile" ? "Saving..." : "Save profile"}
              </button>
            </div>
          </form>

          <div className="tek-settings-panel">
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <Globe size={19} />
              </span>

              <div>
                <h2>Regional preferences</h2>
                <p>Configure your financial display currency</p>
              </div>
            </div>

            <label>DISPLAY CURRENCY</label>
            <select
              value={preferences.currency || currency}
              onChange={(e) => updatePreference("currency", e.target.value)}
              disabled={savingSection === "currency" || loading}
            >
              <option value="USD">US Dollar ($ USD)</option>
              <option value="INR">Indian Rupee (₹ INR)</option>
              <option value="EUR">Euro (€ EUR)</option>
              <option value="GBP">British Pound (£ GBP)</option>
            </select>

            <label style={{ marginTop: 18 }}>DISPLAY LANGUAGE</label>
            <select
              value={language}
              onChange={(e) => {
                const lang = e.target.value;
                setLanguage(lang);
                showToast(`Language changed to ${lang === "te-IN" ? "తెలుగు" : lang === "hi-IN" ? "हिन्दी" : "English"}.`, "success");
              }}
              disabled={loading}
            >
              <option value="en-IN">English (en-IN)</option>
              <option value="te-IN">తెలుగు - Telugu (te-IN)</option>
              <option value="hi-IN">हिन्दी - Hindi (hi-IN)</option>
            </select>

            <div className="tek-panel-save-row">
              <button
                type="button"
                className="tek-panel-save-btn"
                onClick={saveCurrency}
                disabled={isBusy || loading}
              >
                <Save size={15} />
                {savingSection === "currency" ? "Converting..." : "Save currency"}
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
                <h2>Notifications</h2>
                <p>Control your live bell alerts and deadline reminders</p>
              </div>
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>All notifications</strong>
                <span>Master toggle for alert bell notifications</span>
              </div>

              <SettingToggle
                checked={preferences.notifications}
                onChange={(value) => updatePreference("notifications", value)}
              />
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>Budget alerts</strong>
                <span>Warn when spending reaches 80% or exceeds limits</span>
              </div>

              <SettingToggle
                checked={preferences.budgetAlerts}
                onChange={(value) => updatePreference("budgetAlerts", value)}
              />
            </div>

            <div className="tek-setting-row">
              <div>
                <strong>Goal reminders</strong>
                <span>Alert on upcoming (30-day) or overdue goal deadlines</span>
              </div>

              <SettingToggle
                checked={preferences.goalAlerts}
                onChange={(value) => updatePreference("goalAlerts", value)}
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
                {savingSection === "notifications" ? "Saving..." : "Save notifications"}
              </button>
            </div>
          </div>

          <div className="tek-settings-panel">
            <div className="tek-settings-panel-heading">
              <span className="tek-settings-panel-icon">
                <ShieldCheck size={19} />
              </span>

              <div>
                <h2>Account &amp; preferences</h2>
                <p>{user?.name || "Signed-in account"}</p>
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
              Restore default preferences
            </button>

            <button
              type="button"
              className="tek-settings-logout"
              onClick={() => setConfirmAction("logout")}
            >
              <LogOut size={17} />
              Sign out
            </button>
          </div>
        </div>
      </section>

      <ConfirmModal
        open={confirmAction === "reset"}
        title="Restore Default Preferences"
        message="Reset currency and notification preferences to defaults? Your account profile and financial records will not be changed."
        confirmLabel="Restore Defaults"
        loading={savingSection === "reset"}
        onConfirm={executeResetSettings}
        onCancel={() => setConfirmAction(null)}
      />

      <ConfirmModal
        open={confirmAction === "logout"}
        title="Log Out"
        message="Are you sure you want to log out of LifeLedger?"
        confirmLabel="Log Out"
        danger
        onConfirm={executeLogout}
        onCancel={() => setConfirmAction(null)}
      />
    </AppShell>
  );
}

export default Settings;
