import { useNavigate } from "react-router-dom";
import { Settings, Sparkles } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useFinance } from "../context/FinanceContext";
import NotificationBell from "./NotificationBell";

const NAV_ITEMS = [
  { name: "Overview", label: "Dashboard", path: "/" },
  { name: "Transactions", label: "Transactions", path: "/transactions" },
  { name: "Budgets", label: "Budgets", path: "/budgets" },
  { name: "Splits", label: "Splits", path: "/splits" },
  { name: "Analytics", label: "Analytics", path: "/analytics" },
  { name: "Goals", label: "Goals", path: "/goals" },
];

function getInitials(name, email) {
  const source = (name || email || "LL").trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

function AppShell({
  activePage = "Overview",
  title,
  subtitle,
  headerAction = null,
  pageClassName = "",
  hidePageHeader = false,
  children,
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lifestyleConfig, curatedProfile } = useFinance();

  const initials = getInitials(user?.name, user?.email);
  const profileLabel = curatedProfile?.archetypeName || "Personalize";

  return (
    <div className={`bento-app ${pageClassName}`}>
      <div className="bento-frame">
        {/* FLOATING TOP NAVIGATION BAR */}
        <header className="bento-topbar">
          <button
            type="button"
            className="bento-brand"
            onClick={() => navigate("/")}
          >
            <span className="bento-brand-word">
              LifeLedger
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </button>

          <nav className="bento-pill-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => {
              const isActive = item.name === activePage;
              return (
                <button
                  key={item.name}
                  type="button"
                  className={`bento-pill-link ${isActive ? "active" : ""}`}
                  onClick={() => navigate(item.path)}
                  aria-current={isActive ? "page" : undefined}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="bento-topbar-actions">
            <button
              type="button"
              className="bento-profile-btn"
              onClick={() => navigate("/onboarding")}
              title="Retake Financial DNA Quiz to personalize your workspace"
            >
              <Sparkles size={14} aria-hidden="true" />
              <span className="bento-profile-btn-label">{profileLabel}</span>
            </button>

            <button
              type="button"
              className={`bento-circle-btn ${activePage === "Settings" ? "is-active" : ""}`}
              onClick={() => navigate("/settings")}
              aria-label="Settings"
              title="Settings"
            >
              <Settings size={18} />
            </button>

            <NotificationBell buttonClassName="bento-circle-btn" />

            <button
              type="button"
              className="bento-avatar-circle"
              onClick={() => navigate("/settings")}
              title={`${user?.name || "Account"} — Settings`}
              aria-label="Account settings"
            >
              {initials}
            </button>
          </div>
        </header>

        {/* MAIN CONTENT AREA */}
        <main className="bento-content">
          {!hidePageHeader && (title || headerAction) && (
            <div className="bento-page-header">
              <div>
                <span className="bento-page-kicker">
                  {curatedProfile?.archetypeName || lifestyleConfig.label} workspace
                </span>
                <h1>{title}</h1>
                {subtitle && <p className="bento-page-subtitle">{subtitle}</p>}
              </div>

              {headerAction && (
                <div className="bento-page-actions">{headerAction}</div>
              )}
            </div>
          )}

          {children}
        </main>
      </div>
    </div>
  );
}

export default AppShell;
