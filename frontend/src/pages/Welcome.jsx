import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import LandingHero3D from "../components/LandingHero3D";

const SCENE_MODES = [
  { id: "overview", label: "Overview" },
  { id: "exploded", label: "Exploded" },
  { id: "cashflow", label: "Cashflow" },
];

const WORKSPACE_MODULES = [
  {
    id: "dashboard",
    label: "Dashboard",
    heading: "Monthly overview with month-by-month navigation",
    description:
      "Inspect net balance, income vs. expenses, financial health score, and month-end spending pace for the current month or any past month without altering your history.",
    highlights: [
      "Month switcher to compare previous months directly",
      "Real-time month-end pace forecast with safe daily spend",
      "One-click Quick Add modal from anywhere in the workspace",
    ],
    previewLabel: "Monthly Snapshot",
    previewStats: [
      { label: "Net Balance", value: "$24,860.40", tone: "neutral" },
      { label: "Monthly Income", value: "$6,420.00", tone: "income" },
      { label: "Safe Daily Spend", value: "$68.50 / day", tone: "accent" },
    ],
  },
  {
    id: "transactions",
    label: "Transactions",
    heading: "Voice, SMS text, and receipt capture with one-tap save",
    description:
      "Speak or paste an expense note, or scan a paper receipt to auto-fill merchant, amount, date, and category. Filter by month, category, type, or sort order and automate recurring bills.",
    highlights: [
      "Voice-to-text & SMS Smart Fill with inline 1-tap Confirm & Save",
      "Automatic weekly and monthly recurring bills and salary entries",
      "Dynamic filtered totals that update as you search or filter",
    ],
    previewLabel: "Recent Auto-Filled Activity",
    previewStats: [
      { label: "Whole Foods Market", value: "-$84.20", tone: "expense" },
      { label: "Monthly Salary", value: "+$3,210.00", tone: "income" },
      { label: "Cloud Storage · Monthly", value: "-$9.99", tone: "neutral" },
    ],
  },
  {
    id: "budgets",
    label: "Budgets & Goals",
    heading: "Combined budget accuracy and clear monthly goal pace",
    description:
      "Combine an overall monthly cap with category-specific budgets without double-counting expenses, and see the exact monthly savings required to hit each goal deadline.",
    highlights: [
      "Smart deduplication when Overall and category budgets coexist",
      "Per-goal monthly savings target and overdue deadline alerts",
      "Affordability simulator to test major purchases before buying",
    ],
    previewLabel: "Active Budget & Goal Pace",
    previewStats: [
      { label: "Combined Monthly Spend", value: "$1,840 / $2,600", tone: "neutral" },
      { label: "Emergency Fund", value: "Save $320 / mo", tone: "income" },
      { label: "Remaining Headroom", value: "$760.00", tone: "accent" },
    ],
  },
  {
    id: "splits",
    label: "Shared Splits",
    heading: "Separate groups, exact shares, and personal sync",
    description:
      "Keep trips, roommates, and dinners organized in separate groups. Split bills equally or by exact custom amounts, minimize repayments, and optionally log your own share to personal expenses.",
    highlights: [
      "Create and switch between dedicated groups in one click",
      "Toggle Equal Split or Exact Amounts with live total verification",
      "Sync your personal share straight into your personal ledger",
    ],
    previewLabel: "Lisbon Trip · 4 Members",
    previewStats: [
      { label: "Group Total", value: "$1,140.00", tone: "neutral" },
      { label: "Your Share Logged", value: "$285.00", tone: "accent" },
      { label: "Settlements Needed", value: "2 transfers", tone: "income" },
    ],
  },
];

function Welcome() {
  const navigate = useNavigate();
  const { isAuthenticated, loginDemo } = useAuth();

  const [sceneMode, setSceneMode] = useState("overview");
  const [activeModuleId, setActiveModuleId] = useState("dashboard");
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");

  const activeModule =
    WORKSPACE_MODULES.find((item) => item.id === activeModuleId) ||
    WORKSPACE_MODULES[0];

  const handleLaunchDemo = async () => {
    if (isAuthenticated) {
      navigate("/");
      return;
    }
    setError("");
    setDemoLoading(true);
    try {
      await loginDemo("individual");
      navigate("/");
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to launch the demo workspace right now."
      );
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="ll-landing">
      {/* 3-ZONE TOP BAR CONTRACT */}
      <header className="ll-landing-nav">
        <div className="ll-landing-nav-inner">
          <Link to="/" className="ll-landing-brand">
            <span className="bento-brand-word">
              LifeLedger
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </Link>

          <nav className="ll-landing-links" aria-label="Primary navigation">
            <a href="#features" className="ll-landing-link">
              Features
            </a>
            <a href="#architecture" className="ll-landing-link">
              Workspace
            </a>
            <a href="#get-started" className="ll-landing-link">
              Get Started
            </a>
            {isAuthenticated ? (
              <Link to="/" className="ll-landing-link">
                Dashboard
              </Link>
            ) : (
              <Link to="/login" className="ll-landing-link">
                Sign in
              </Link>
            )}
          </nav>

          <div className="ll-landing-nav-cta">
            <button
              type="button"
              className="ll-landing-primary-btn"
              onClick={handleLaunchDemo}
              disabled={demoLoading}
            >
              {isAuthenticated
                ? "Open Dashboard"
                : demoLoading
                  ? "Loading Demo..."
                  : "Try Live Demo"}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="ll-landing-main">
        {/* HERO SPLIT: TYPOGRAPHY + INTERACTIVE 3D ARCHITECTURAL SCULPTURE */}
        <section className="ll-landing-hero">
          <div className="ll-landing-hero-copy">
            <p className="ll-landing-kicker">
              Personal &amp; Group Finance Platform
            </p>
            <h1 className="ll-landing-headline">
              Financial clarity, built with architectural precision.
            </h1>
            <p className="ll-landing-subcopy">
              Track daily cashflow, log transactions by voice or receipt, keep
              monthly budgets on pace, and settle multi-group bills inside one
              structured workspace.
            </p>

            <div className="ll-landing-hero-actions">
              <button
                type="button"
                className="ll-landing-primary-btn lg"
                onClick={handleLaunchDemo}
                disabled={demoLoading}
              >
                {isAuthenticated
                  ? "Return to Dashboard"
                  : demoLoading
                    ? "Preparing 6-Month Portfolio..."
                    : "Launch Live Demo"}
                <ArrowRight size={17} aria-hidden="true" />
              </button>

              {!isAuthenticated && (
                <Link to="/register" className="ll-landing-ghost-link">
                  Create free account
                </Link>
              )}
            </div>

            {error && <p className="ll-landing-error">{error}</p>}

            <div className="ll-landing-meta-line">
              <span>Voice &amp; Receipt Capture</span>
              <span aria-hidden="true">·</span>
              <span>4 Currencies</span>
              <span aria-hidden="true">·</span>
              <span>Exact Group Splits</span>
            </div>
          </div>

          <div className="ll-landing-hero-3d-shell">
            <LandingHero3D viewMode={sceneMode} />

            {/* COMPACT BOTTOM 3D VIEWPORT DOCK (NO SIDE OCCLUSION, NO BACKDROP-FILTER) */}
            <div
              className="ll-hero3d-dock"
              role="group"
              aria-label="3D structure view mode"
            >
              <div className="ll-hero3d-dock-tabs">
                {SCENE_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`ll-hero3d-dock-btn ${
                      sceneMode === mode.id ? "active" : ""
                    }`}
                    onClick={() => setSceneMode(mode.id)}
                    aria-pressed={sceneMode === mode.id}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <span className="ll-hero3d-dock-hint">Drag to orbit</span>
            </div>
          </div>
        </section>

        {/* FULL-WIDTH 4-COLUMN ARCHITECTURAL METRIC STRIP */}
        <section
          className="ll-landing-metrics"
          aria-label="Platform highlights"
        >
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">6 Months</strong>
            <span>Pre-loaded demo portfolio ready in one click</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">4 Currencies</strong>
            <span>Automatic conversion across USD, EUR, GBP &amp; INR</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">3 Entry Modes</strong>
            <span>Quick Add, voice/SMS Smart Fill &amp; receipt scan</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">Full Persistence</strong>
            <span>Real database storage for budgets, goals &amp; splits</span>
          </div>
        </section>

        {/* ASYMMETRIC BENTO CAPABILITIES SECTION */}
        <section id="features" className="ll-landing-section">
          <div className="ll-landing-section-head">
            <p className="ll-landing-kicker">Core Structure</p>
            <h2>Designed around how real monthly finances move.</h2>
          </div>

          <div className="ll-landing-bento">
            {/* 01. WIDE CARD */}
            <article className="ll-landing-card span-2">
              <span className="ll-card-index">01. Cashflow &amp; Pace</span>
              <h3>Readable month-end pace, before you overspend.</h3>
              <p>
                Compare your current daily spending pace against the remaining
                days in the month. Switch seamlessly between current and past
                months to see how your balance and savings rate evolved.
              </p>

              <div className="ll-structural-pace" aria-hidden="true">
                <div className="ll-structural-pace-row">
                  <span>Spent to date</span>
                  <strong className="tabular-nums">$1,420 / $2,200</strong>
                </div>
                <div className="ll-structural-track">
                  <div
                    className="ll-structural-fill"
                    style={{ width: "64%" }}
                  />
                </div>
                <div className="ll-structural-pace-foot">
                  <span>11 days remaining</span>
                  <span className="income-text tabular-nums">
                    $70.90 safe daily spend
                  </span>
                </div>
              </div>
            </article>

            {/* 02. COMPACT CARD */}
            <article className="ll-landing-card">
              <span className="ll-card-index">02. Smart Capture</span>
              <h3>Speak, paste, or scan receipts.</h3>
              <p>
                Dictate an expense by voice, paste a bank alert, or upload a
                receipt photo. Review the extracted entry inline and save it in
                one tap.
              </p>
              <div className="ll-structural-sample" aria-hidden="true">
                <div className="ll-structural-sample-row">
                  <span>“Lunch at Oak Bistro 24.50”</span>
                  <strong className="tabular-nums">-$24.50</strong>
                </div>
                <div className="ll-structural-sample-meta">
                  <span>Food &amp; Dining</span>
                  <span aria-hidden="true">·</span>
                  <span>Today</span>
                  <span aria-hidden="true">·</span>
                  <span className="accent-text">Ready to save</span>
                </div>
              </div>
            </article>

            {/* 03. COMPACT CARD */}
            <article className="ll-landing-card">
              <span className="ll-card-index">03. Group Splits</span>
              <h3>Equal or exact shares across groups.</h3>
              <p>
                Separate roommate bills from weekend trips. Split expenses
                evenly or enter exact amounts per person, then sync your own
                share straight into personal transactions.
              </p>
              <div className="ll-structural-sample" aria-hidden="true">
                <div className="ll-structural-sample-row">
                  <span>Alex pays You</span>
                  <strong className="income-text tabular-nums">$70.00</strong>
                </div>
                <div className="ll-structural-sample-meta">
                  <span>Exact split verified</span>
                  <span aria-hidden="true">·</span>
                  <span>1 transfer settles group</span>
                </div>
              </div>
            </article>

            {/* 04. WIDE CARD */}
            <article className="ll-landing-card span-2">
              <span className="ll-card-index">
                04. Budgets, Recurring Bills &amp; Goals
              </span>
              <h3>Accurate combined budgets and clear monthly goal targets.</h3>
              <p>
                Set both an overall monthly budget and category limits without
                double-counting your expenses. Automate weekly or monthly
                recurring transactions and view the exact monthly amount needed
                to meet every savings deadline.
              </p>

              <div className="ll-structural-cols" aria-hidden="true">
                <div>
                  <span className="ll-mini-label">Recurring schedule</span>
                  <strong>Rent · Monthly · Auto-logged</strong>
                </div>
                <div>
                  <span className="ll-mini-label">Savings pace</span>
                  <strong className="income-text tabular-nums">
                    Save $340 / month
                  </strong>
                </div>
                <div>
                  <span className="ll-mini-label">Budget integrity</span>
                  <strong>Unique expenses counted once</strong>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* INTERACTIVE WORKSPACE ARCHITECTURE EXPLORER */}
        <section id="architecture" className="ll-landing-section">
          <div className="ll-landing-section-head">
            <p className="ll-landing-kicker">Inside the Workspace</p>
            <h2>Every financial module connected in one layout.</h2>
          </div>

          <div className="ll-arch-panel">
            <div
              className="ll-arch-tabs"
              role="tablist"
              aria-label="LifeLedger modules"
            >
              {WORKSPACE_MODULES.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  role="tab"
                  aria-selected={activeModule.id === mod.id}
                  className={`ll-arch-tab ${
                    activeModule.id === mod.id ? "active" : ""
                  }`}
                  onClick={() => setActiveModuleId(mod.id)}
                >
                  {mod.label}
                </button>
              ))}
            </div>

            <div className="ll-arch-body" role="tabpanel">
              <div className="ll-arch-copy">
                <h3>{activeModule.heading}</h3>
                <p>{activeModule.description}</p>
                <ul className="ll-arch-list">
                  {activeModule.highlights.map((line) => (
                    <li key={line}>
                      <Check size={15} aria-hidden="true" />
                      <span>{line}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="ll-arch-preview">
                <div className="ll-arch-preview-head">
                  <span>{activeModule.previewLabel}</span>
                  <span>Live structure</span>
                </div>
                <div className="ll-arch-preview-rows">
                  {activeModule.previewStats.map((stat) => (
                    <div key={stat.label} className="ll-arch-preview-row">
                      <span>{stat.label}</span>
                      <strong className={`tabular-nums tone-${stat.tone}`}>
                        {stat.value}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* FINAL CONVERSION BAND */}
        <section id="get-started" className="ll-landing-cta-band">
          <div>
            <h2>Explore the full workspace in one click.</h2>
            <p>
              Launch the pre-populated 6-month demo account with zero sign-up,
              or create your own personalized workspace in 20 seconds.
            </p>
          </div>
          <div className="ll-landing-cta-actions">
            <button
              type="button"
              className="ll-landing-primary-btn lg"
              onClick={handleLaunchDemo}
              disabled={demoLoading}
            >
              {isAuthenticated
                ? "Open Dashboard"
                : demoLoading
                  ? "Loading Demo..."
                  : "Launch Live Demo"}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            {!isAuthenticated && (
              <Link to="/login" className="ll-landing-secondary-btn">
                Sign in
              </Link>
            )}
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="ll-landing-footer">
        <div className="ll-landing-footer-inner">
          <span className="ll-landing-footer-brand">LifeLedger</span>
          <div className="ll-landing-footer-links">
            <a href="#features">Features</a>
            <a href="#architecture">Workspace</a>
            {!isAuthenticated ? (
              <>
                <Link to="/login">Sign in</Link>
                <Link to="/register">Create account</Link>
              </>
            ) : (
              <Link to="/">Dashboard</Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Welcome;
