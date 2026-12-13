import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Box, LogOut, Plus, Settings, Sparkles } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useFinance } from "../context/FinanceContext";
import NotificationBell from "./NotificationBell";
import QuickAddTransactionModal from "./QuickAddTransactionModal";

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
  const { user, logout } = useAuth();
  const { lifestyleConfig, curatedProfile } = useFinance();

  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    };
    const handleEsc = (event) => {
      if (event.key === "Escape") setAccountMenuOpen(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [accountMenuOpen]);

  const initials = getInitials(user?.name, user?.email);

  const handleSignOut = () => {
    setAccountMenuOpen(false);
    logout();
    navigate("/", { replace: true });
  };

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
              className="bento-quick-add-btn"
              onClick={() => setQuickAddOpen(true)}
              title="Quick add a transaction"
            >
              <Plus size={15} aria-hidden="true" />
              <span>Add</span>
            </button>

            <NotificationBell buttonClassName="bento-circle-btn" />

            <div className="bento-account-wrap" ref={menuRef}>
              <button
                type="button"
                className={`bento-avatar-circle ${accountMenuOpen || activePage === "Settings" ? "is-active" : ""}`}
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                title={`${user?.name || "Account"} menu`}
                aria-label="Account menu"
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
              >
                {initials}
              </button>

              {accountMenuOpen && (
                <div className="bento-account-menu" role="menu">
                  <div className="bento-account-menu-head">
                    <strong>{user?.name || "Account"}</strong>
                    <span>{user?.email || ""}</span>
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    className="bento-account-menu-item"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/settings");
                    }}
                  >
                    <Settings size={15} /> Settings
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="bento-account-menu-item"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/onboarding");
                    }}
                  >
                    <Sparkles size={15} />{" "}
                    {curatedProfile ? "Retake DNA quiz" : "Personalize workspace"}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    className="bento-account-menu-item"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      navigate("/welcome");
                    }}
                  >
                    <Box size={15} /> Opening showcase
                  </button>

                  <div className="bento-account-menu-divider" />

                  <button
                    type="button"
                    role="menuitem"
                    className="bento-account-menu-item danger"
                    onClick={handleSignOut}
                  >
                    <LogOut size={15} /> Sign out
                  </button>
                </div>
              )}
            </div>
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

      <QuickAddTransactionModal
        open={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
      />
    </div>
  );
}

export default AppShell;
