
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useFinance } from "../context/FinanceContext";
import { useAuth } from "../context/AuthContext";
import API from "../services/api";

import {
  LayoutDashboard,
  Receipt,
  Wallet,
  Target,
  BarChart3,
  Settings as SettingsIcon,
  Bell,
  Zap,
  User,
  Globe,
  Palette,
  ShieldCheck,
  Database,
  Save,
  RotateCcw,
  Moon,
  Sun,
  Smartphone,
  LogOut,
} from "lucide-react";

const defaultProfile = {
  name: "LifeLedger User",
  email: "user@lifeledger.com",
};

const defaultPreferences = {
  currency: "INR",
  theme: "dark",
  notifications: true,
  budgetAlerts: true,
  goalAlerts: true,
  weeklyReport: false,
};

const loadStoredData = (key, fallback) => {
  try {
    const saved = localStorage.getItem(key);
    return saved
      ? { ...fallback, ...JSON.parse(saved) }
      : fallback;
  } catch {
    return fallback;
  }
};

function Settings() {
  const navigate = useNavigate();
  const { currency, setCurrency } = useFinance();
  const { logout, user } = useAuth();

  const [profile, setProfile] = useState(() =>
    loadStoredData("lifeledger-profile", defaultProfile)
  );

  const [preferences, setPreferences] = useState(() => ({
    ...loadStoredData(
      "lifeledger-preferences",
      defaultPreferences
    ),
    currency,
  }));

  const [savedMessage, setSavedMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Load profile and preferences from the database
  useEffect(() => {
    let cancelled = false;

    const loadSettings = async () => {
      try {
        const [profileResponse, preferencesResponse] =
          await Promise.all([
            API.get("/settings/profile"),
            API.get("/settings/preferences"),
          ]);

        if (cancelled) return;

        if (profileResponse.data.success) {
          const databaseProfile = {
            ...defaultProfile,
            ...profileResponse.data.profile,
          };

          setProfile(databaseProfile);

          localStorage.setItem(
            "lifeledger-profile",
            JSON.stringify(databaseProfile)
          );
        }

        if (preferencesResponse.data.success) {
          const databasePreferences = {
            currency: preferencesResponse.data.preferences.currency,
            theme: preferencesResponse.data.preferences.theme,
            notifications:
              preferencesResponse.data.preferences.notifications,
            budgetAlerts:
              preferencesResponse.data.preferences.budget_alerts,
            goalAlerts:
              preferencesResponse.data.preferences.goal_alerts,
            weeklyReport:
              preferencesResponse.data.preferences.weekly_report,
          };

          setPreferences(databasePreferences);
          setCurrency(databasePreferences.currency);

          localStorage.setItem(
            "lifeledger-preferences",
            JSON.stringify(databasePreferences)
          );
        }
      } catch (error) {
        console.error("Could not load settings from database:", error);

        if (!cancelled) {
          setSavedMessage(
            "Could not connect to database. Showing browser backup."
          );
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
  }, [setCurrency]);

  const updateProfile = (key, value) => {
    setProfile((previous) => ({
      ...previous,
      [key]: value,
    }));

    setSavedMessage("");
  };

  const updatePreference = (key, value) => {
    setPreferences((previous) => ({
      ...previous,
      [key]: value,
    }));

    if (key === "currency") {
      setCurrency(value);
    }

    setSavedMessage("");
  };

  // Save profile and preferences to SQLite
  const saveSettings = async () => {
    if (!profile.name.trim() || !profile.email.trim()) {
      alert("Please enter your name and email address.");
      return;
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(profile.email.trim())) {
      alert("Please enter a valid email address.");
      return;
    }

    const updatedProfile = {
      name: profile.name.trim(),
      email: profile.email.trim(),
    };

    const updatedPreferences = {
      ...preferences,
      currency,
    };

    setSaving(true);
    setSavedMessage("");

    try {
      const [profileResponse, preferencesResponse] =
        await Promise.all([
          API.put("/settings/profile", updatedProfile),
          API.put("/settings/preferences", {
            currency: updatedPreferences.currency,
            theme: updatedPreferences.theme,
            notifications: updatedPreferences.notifications,
            budgetAlerts: updatedPreferences.budgetAlerts,
            goalAlerts: updatedPreferences.goalAlerts,
            weeklyReport: updatedPreferences.weeklyReport,
          }),
        ]);

      if (
        !profileResponse.data.success ||
        !preferencesResponse.data.success
      ) {
        throw new Error("Settings could not be saved.");
      }

      setProfile(updatedProfile);
      setPreferences(updatedPreferences);

      localStorage.setItem(
        "lifeledger-profile",
        JSON.stringify(updatedProfile)
      );

      localStorage.setItem(
        "lifeledger-preferences",
        JSON.stringify(updatedPreferences)
      );

      setSavedMessage("Settings saved successfully to database!");
    } catch (error) {
      console.error("Settings save failed:", error);

      setSavedMessage(
        error.response?.data?.message ||
          "Could not save settings. Please check your backend."
      );
    } finally {
      setSaving(false);
    }
  };

  // Reset database settings
  const resetSettings = async () => {
    if (
      !window.confirm(
        "Reset all settings to their default values?"
      )
    ) {
      return;
    }

    setSaving(true);
    setSavedMessage("");

    try {
      const [profileResponse, preferencesResponse] =
        await Promise.all([
          API.put("/settings/profile", defaultProfile),
          API.put("/settings/preferences", {
            currency: "INR",
            theme: "dark",
            notifications: true,
            budgetAlerts: true,
            goalAlerts: true,
            weeklyReport: false,
          }),
        ]);

      if (
        !profileResponse.data.success ||
        !preferencesResponse.data.success
      ) {
        throw new Error("Could not reset settings.");
      }

      setProfile({ ...defaultProfile });
      setPreferences({ ...defaultPreferences });
      setCurrency("INR");

      localStorage.setItem(
        "lifeledger-profile",
        JSON.stringify(defaultProfile)
      );

      localStorage.setItem(
        "lifeledger-preferences",
        JSON.stringify(defaultPreferences)
      );

      setSavedMessage("Default settings restored successfully!");
    } catch (error) {
      console.error("Settings reset failed:", error);

      setSavedMessage(
        error.response?.data?.message ||
          "Could not reset settings. Please try again."
      );
    } finally {
      setSaving(false);
    }
  };

  // Log out the current commander
  const handleLogout = () => {
    const confirmed = window.confirm(
      "Are you sure you want to log out of LifeLedger?"
    );

    if (!confirmed) return;

    logout();

    // Clear browser-side financial data backups
    localStorage.removeItem("lifeledger-transactions");
    localStorage.removeItem("lifeledger-budgets");
    localStorage.removeItem("lifeledger-goals");
    localStorage.removeItem("lifeledger-profile");
    localStorage.removeItem("lifeledger-preferences");

    navigate("/login", { replace: true });
  };

  const Toggle = ({ checked, onChange }) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      className={`tek-setting-toggle ${
        checked ? "enabled" : ""
      }`}
      onClick={() => onChange(!checked)}
    >
      <span />
    </button>
  );

  return (
    <div className="tek-dashboard tek-transactions tek-settings">
      <aside className="tek-sidebar">
        <div className="tek-brand">
          <div className="tek-brand-icon">
            <Zap size={24} />
          </div>

          <div>
            <h2>LIFELEDGER</h2>
            <span>TEK FINANCIAL SYSTEM</span>
          </div>
        </div>

        <div className="tek-sidebar-label">COMMAND MENU</div>

        <nav className="tek-nav">
          <button
            className="tek-nav-item"
            onClick={() => navigate("/")}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/transactions")}
          >
            <Receipt size={18} />
            <span>Transactions</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/budgets")}
          >
            <Wallet size={18} />
            <span>Budgets</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/analytics")}
          >
            <BarChart3 size={18} />
            <span>Analytics</span>
          </button>

          <button
            className="tek-nav-item"
            onClick={() => navigate("/goals")}
          >
            <Target size={18} />
            <span>Goals</span>
          </button>
        </nav>

        <div className="tek-sidebar-bottom">
          <button className="tek-nav-item active">
            <SettingsIcon size={18} />
            <span>Settings</span>
          </button>

          <div className="tek-system-status">
            <span className="tek-status-dot" />
            SYSTEM ONLINE
          </div>

          <span className="tek-sidebar-version">
            FINANCIAL DATABASE v1.0
          </span>
        </div>
      </aside>

      <main className="tek-main">
        <header className="tek-header">
          <div>
            <div className="tek-header-eyebrow">
              <ShieldCheck size={13} /> SYSTEM CONFIGURATION
            </div>

            <h1>Settings Center</h1>
          </div>

          <div className="tek-header-right">
            <span className="tek-live-indicator">SYSTEM ONLINE</span>

            <button
              className="tek-icon-button"
              aria-label="Notifications"
            >
              <Bell size={19} />
            </button>

            <div className="tek-user-avatar">
              {(user?.name || "S").charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <section className="tek-transaction-intro">
          <div>
            <div className="tek-intro-tag">
              <Zap size={14} /> TEK SYSTEM CONTROL
            </div>

            <h2>
              System <span>Configuration.</span>
            </h2>

            <p>
              Customize your financial command center.
              Manage your profile, preferences and system controls.
            </p>
          </div>

          <div className="tek-intro-icon">
            <SettingsIcon size={42} />
          </div>
        </section>

        {loading && (
          <div className="tek-settings-message">
            <Database size={17} />
            Loading settings from database...
          </div>
        )}

        {savedMessage && (
          <div className="tek-settings-message">
            <ShieldCheck size={17} />
            {savedMessage}
          </div>
        )}

        <section className="tek-settings-layout">
          <div className="tek-settings-main">
            <div className="tek-settings-panel">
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
                onChange={(e) =>
                  updateProfile("name", e.target.value)
                }
                placeholder="Enter your name"
              />

              <label>EMAIL ADDRESS</label>

              <input
                type="email"
                value={profile.email}
                onChange={(e) =>
                  updateProfile("email", e.target.value)
                }
                placeholder="Enter your email"
              />
            </div>

            <div className="tek-settings-panel">
              <div className="tek-settings-panel-heading">
                <span className="tek-settings-panel-icon">
                  <Globe size={19} />
                </span>

                <div>
                  <h2>Regional preferences</h2>
                  <p>Configure your financial display preferences</p>
                </div>
              </div>

              <label>DISPLAY CURRENCY</label>

              <select
                value={currency}
                onChange={(e) =>
                  updatePreference("currency", e.target.value)
                }
              >
                <option value="INR">Indian Rupee (₹ INR)</option>
                <option value="USD">US Dollar ($ USD)</option>
                <option value="EUR">Euro (€ EUR)</option>
                <option value="GBP">British Pound (£ GBP)</option>
              </select>

              <div className="tek-settings-info">
                <Globe size={17} />

                <span>
                  Your selected currency updates the financial
                  displays across LifeLedger. Existing amounts
                  are not automatically converted.
                </span>
              </div>
            </div>

            <div className="tek-settings-panel">
              <div className="tek-settings-panel-heading">
                <span className="tek-settings-panel-icon">
                  <Palette size={19} />
                </span>

                <div>
                  <h2>Appearance</h2>
                  <p>Choose your command center appearance</p>
                </div>
              </div>

              <div className="tek-theme-options">
                <button
                  type="button"
                  className={`tek-theme-option ${
                    preferences.theme === "dark" ? "selected" : ""
                  }`}
                  onClick={() => updatePreference("theme", "dark")}
                >
                  <Moon size={21} />
                  <span>TEK Dark</span>
                  <small>Current command theme</small>
                </button>

                <button
                  type="button"
                  className={`tek-theme-option ${
                    preferences.theme === "light" ? "selected" : ""
                  }`}
                  onClick={() => updatePreference("theme", "light")}
                >
                  <Sun size={21} />
                  <span>Light Mode</span>
                  <small>Preference selection</small>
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
                  <p>Control your system alerts</p>
                </div>
              </div>

              <div className="tek-setting-row">
                <div>
                  <strong>All notifications</strong>
                  <span>Master notification preference</span>
                </div>

                <Toggle
                  checked={preferences.notifications}
                  onChange={(value) =>
                    updatePreference("notifications", value)
                  }
                />
              </div>

              <div className="tek-setting-row">
                <div>
                  <strong>Budget alerts</strong>
                  <span>Budget threshold reminders</span>
                </div>

                <Toggle
                  checked={preferences.budgetAlerts}
                  onChange={(value) =>
                    updatePreference("budgetAlerts", value)
                  }
                />
              </div>

              <div className="tek-setting-row">
                <div>
                  <strong>Goal reminders</strong>
                  <span>Financial goal progress alerts</span>
                </div>

                <Toggle
                  checked={preferences.goalAlerts}
                  onChange={(value) =>
                    updatePreference("goalAlerts", value)
                  }
                />
              </div>

              <div className="tek-setting-row">
                <div>
                  <strong>Weekly report</strong>
                  <span>Weekly financial summary preference</span>
                </div>

                <Toggle
                  checked={preferences.weeklyReport}
                  onChange={(value) =>
                    updatePreference("weeklyReport", value)
                  }
                />
              </div>
            </div>

            <div className="tek-settings-panel tek-settings-security">
              <div className="tek-settings-panel-heading">
                <span className="tek-settings-panel-icon">
                  <Database size={19} />
                </span>

                <div>
                  <h2>Data management</h2>
                  <p>Database configuration controls</p>
                </div>
              </div>

              <div className="tek-settings-info-block">
                <ShieldCheck size={22} />

                <div>
                  <strong>SQLite database active</strong>
                  <span>
                    Your profile and preferences are saved
                    in the LifeLedger database.
                  </span>
                </div>
              </div>

              <button
                type="button"
                className="tek-settings-reset"
                onClick={resetSettings}
                disabled={saving}
              >
                <RotateCcw size={16} />
                Restore default settings
              </button>
            </div>

            <div className="tek-settings-system-card">
              <Smartphone size={21} />

              <div>
                <strong>LIFELEDGER v1.0</strong>
                <span>TEK FINANCIAL SYSTEM</span>
                <span className="tek-settings-online">
                  ● ALL SYSTEMS OPERATIONAL
                </span>
              </div>
            </div>

            {/* COMMANDER SESSION AND LOGOUT */}
            <div className="tek-settings-panel">
              <div className="tek-settings-panel-heading">
                <span className="tek-settings-panel-icon">
                  <ShieldCheck size={19} />
                </span>

                <div>
                  <h2>Commander Session</h2>
                  <p>{user?.name || "Logged-in Commander"}</p>
                </div>
              </div>

              <button
                type="button"
                className="tek-settings-logout"
                onClick={handleLogout}
              >
                <LogOut size={17} />
                LOG OUT OF LIFELEDGER
              </button>
            </div>
          </div>
        </section>

        <div className="tek-settings-save-row">
          <button
            type="button"
            className="tek-settings-save"
            onClick={saveSettings}
            disabled={saving || loading}
          >
            <Save size={17} />
            {saving ? "Saving..." : "Save Configuration"}
          </button>
        </div>

        <footer className="tek-footer">
          <span>LIFELEDGER FINANCIAL SYSTEM</span>
          <span>TEK DATABASE • CONFIGURATION ONLINE</span>
        </footer>
      </main>
    </div>
  );
}

export default Settings;
