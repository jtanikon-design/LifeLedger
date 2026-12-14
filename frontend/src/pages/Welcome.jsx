import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, Check } from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { translateAuthError } from "../utils/localeFormat";
import LandingHero3D from "../components/LandingHero3D";

const SCENE_MODE_IDS = ["overview", "exploded", "cashflow"];
const LANGUAGE_CODES = ["en-IN", "te-IN", "hi-IN"];
const VOICE_SAMPLE_IDS = ["telugu", "hindi", "hinglish"];

function Welcome() {
  const navigate = useNavigate();
  const { isAuthenticated, loginDemo } = useAuth();
  const { language, setLanguage, t } = useLanguage();

  const [sceneMode, setSceneMode] = useState("overview");
  const [activeModuleId, setActiveModuleId] = useState("dashboard");
  const [voiceSampleId, setVoiceSampleId] = useState("telugu");
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState("");

  const activeLanguageLabel = t(`onboarding.languageOptions.${language}`);

  const workspaceModules = useMemo(
    () => [
      {
        id: "dashboard",
        label: t("welcome.modules.dashboard.label"),
        heading: t("welcome.modules.dashboard.heading"),
        description: t("welcome.modules.dashboard.description"),
        highlights: [
          t("welcome.modules.dashboard.highlight1"),
          t("welcome.modules.dashboard.highlight2"),
          t("welcome.modules.dashboard.highlight3"),
        ],
        previewLabel: t("welcome.modules.dashboard.previewLabel"),
        previewStats: [
          {
            label: t("welcome.modules.dashboard.stat1"),
            value: "$24,860.40",
            tone: "neutral",
          },
          {
            label: t("welcome.modules.dashboard.stat2"),
            value: "$6,420.00",
            tone: "income",
          },
          {
            label: t("welcome.modules.dashboard.stat3"),
            value: `$68.50 ${t("dates.perDay")}`,
            tone: "accent",
          },
        ],
      },
      {
        id: "transactions",
        label: t("welcome.modules.transactions.label"),
        heading: t("welcome.modules.transactions.heading"),
        description: t("welcome.modules.transactions.description"),
        highlights: [
          t("welcome.modules.transactions.highlight1"),
          t("welcome.modules.transactions.highlight2"),
          t("welcome.modules.transactions.highlight3"),
        ],
        previewLabel: t("welcome.modules.transactions.previewLabel"),
        previewStats: [
          { label: "Whole Foods Market", value: "-$84.20", tone: "expense" },
          { label: t("categories.salary"), value: "+$3,210.00", tone: "income" },
          {
            label: `${t("categories.subscriptions")} · ${t("analytics.cadences.Monthly")}`,
            value: "-$9.99",
            tone: "neutral",
          },
        ],
      },
      {
        id: "budgets",
        label: t("welcome.modules.budgets.label"),
        heading: t("welcome.modules.budgets.heading"),
        description: t("welcome.modules.budgets.description"),
        highlights: [
          t("welcome.modules.budgets.highlight1"),
          t("welcome.modules.budgets.highlight2"),
          t("welcome.modules.budgets.highlight3"),
        ],
        previewLabel: t("welcome.modules.budgets.previewLabel"),
        previewStats: [
          {
            label: t("welcome.modules.budgets.stat1"),
            value: "$1,840 / $2,600",
            tone: "neutral",
          },
          {
            label: t("welcome.modules.budgets.stat2"),
            value: t("welcome.cards.savingsPaceSample", { amount: "$320" }),
            tone: "income",
          },
          {
            label: t("welcome.modules.budgets.stat3"),
            value: "$760.00",
            tone: "accent",
          },
        ],
      },
      {
        id: "splits",
        label: t("welcome.modules.splits.label"),
        heading: t("welcome.modules.splits.heading"),
        description: t("welcome.modules.splits.description"),
        highlights: [
          t("welcome.modules.splits.highlight1"),
          t("welcome.modules.splits.highlight2"),
          t("welcome.modules.splits.highlight3"),
        ],
        previewLabel: t("welcome.modules.splits.previewLabel"),
        previewStats: [
          {
            label: t("welcome.modules.splits.stat1"),
            value: "$1,140.00",
            tone: "neutral",
          },
          {
            label: t("welcome.modules.splits.stat2"),
            value: "$285.00",
            tone: "accent",
          },
          {
            label: t("welcome.modules.splits.stat3"),
            value: "2",
            tone: "income",
          },
        ],
      },
      {
        id: "analytics",
        label: t("welcome.modules.analytics.label"),
        heading: t("welcome.modules.analytics.heading"),
        description: t("welcome.modules.analytics.description"),
        highlights: [
          t("welcome.modules.analytics.highlight1"),
          t("welcome.modules.analytics.highlight2"),
          t("welcome.modules.analytics.highlight3"),
        ],
        previewLabel: t("welcome.modules.analytics.previewLabel"),
        previewStats: [
          {
            label: t("welcome.modules.analytics.stat1"),
            value: "$2,480.00",
            tone: "neutral",
          },
          {
            label: t("welcome.modules.analytics.stat2"),
            value: "4",
            tone: "accent",
          },
          {
            label: t("welcome.modules.analytics.stat3"),
            value: activeLanguageLabel,
            tone: "income",
          },
        ],
      },
    ],
    [t, activeLanguageLabel]
  );

  const activeModule =
    workspaceModules.find((item) => item.id === activeModuleId) ||
    workspaceModules[0];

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
        translateAuthError(err.response?.data?.message, "welcome.demoError", t)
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
              {t("app.name")}
              <span className="bento-brand-underline" aria-hidden="true" />
            </span>
          </Link>

          <nav className="ll-landing-links" aria-label={t("a11y.primaryNavigation")}>
            <a href="#features" className="ll-landing-link">
              {t("nav.features")}
            </a>
            <a href="#architecture" className="ll-landing-link">
              {t("nav.workspace")}
            </a>
            <a href="#get-started" className="ll-landing-link">
              {t("nav.getStarted")}
            </a>
            {isAuthenticated ? (
              <Link to="/" className="ll-landing-link">
                {t("nav.dashboard")}
              </Link>
            ) : (
              <Link to="/login" className="ll-landing-link">
                {t("nav.signIn")}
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
                ? t("welcome.openDashboard")
                : demoLoading
                  ? t("welcome.loadingDemo")
                  : t("welcome.tryLiveDemo")}
              <ArrowRight size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="ll-landing-main">
        {/* HERO SPLIT: TYPOGRAPHY + INTERACTIVE 3D ARCHITECTURAL SCULPTURE */}
        <section className="ll-landing-hero">
          <div className="ll-landing-hero-copy">
            <p className="ll-landing-kicker">{t("welcome.kicker")}</p>
            <h1 className="ll-landing-headline">{t("welcome.headline")}</h1>
            <p className="ll-landing-subcopy">{t("welcome.subcopy")}</p>

            <div className="ll-landing-hero-actions">
              <button
                type="button"
                className="ll-landing-primary-btn lg"
                onClick={handleLaunchDemo}
                disabled={demoLoading}
              >
                {isAuthenticated
                  ? t("welcome.returnToDashboard")
                  : demoLoading
                    ? t("welcome.preparingPortfolio")
                    : t("welcome.launchLiveDemo")}
                <ArrowRight size={17} aria-hidden="true" />
              </button>

              {!isAuthenticated && (
                <Link to="/register" className="ll-landing-ghost-link">
                  {t("welcome.createFreeAccount")}
                </Link>
              )}
            </div>

            {error && (
              <p className="ll-landing-error" role="alert">
                {error}
              </p>
            )}

            <div className="ll-landing-lang-row">
              <span className="ll-landing-lang-label">
                {t("welcome.heroLanguageLabel")}
              </span>
              <div
                className="ll-landing-lang-tabs"
                role="group"
                aria-label={t("a11y.landingLanguageGroup")}
              >
                {LANGUAGE_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={`ll-landing-lang-btn ${
                      language === code ? "active" : ""
                    }`}
                    aria-pressed={language === code}
                    onClick={() => setLanguage(code)}
                  >
                    {t(`onboarding.languageOptions.${code}`)}
                  </button>
                ))}
              </div>
            </div>

            <div className="ll-landing-meta-line">
              <span>{t("welcome.metaVoiceReceipt")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("welcome.metaLanguages")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("welcome.metaCurrencies")}</span>
              <span aria-hidden="true">·</span>
              <span>{t("welcome.metaExactSplits")}</span>
            </div>
          </div>

          <div className="ll-landing-hero-3d-shell">
            <LandingHero3D viewMode={sceneMode} />

            {/* COMPACT BOTTOM 3D VIEWPORT DOCK */}
            <div
              className="ll-hero3d-dock"
              role="group"
              aria-label={t("a11y.viewModeGroup")}
            >
              <div className="ll-hero3d-dock-tabs">
                {SCENE_MODE_IDS.map((modeId) => (
                  <button
                    key={modeId}
                    type="button"
                    className={`ll-hero3d-dock-btn ${
                      sceneMode === modeId ? "active" : ""
                    }`}
                    onClick={() => setSceneMode(modeId)}
                    aria-pressed={sceneMode === modeId}
                  >
                    {t(`welcome.sceneModes.${modeId}`)}
                  </button>
                ))}
              </div>
              <span className="ll-hero3d-dock-hint">{t("welcome.dragToOrbit")}</span>
            </div>
          </div>
        </section>

        {/* FULL-WIDTH 4-COLUMN ARCHITECTURAL METRIC STRIP */}
        <section
          className="ll-landing-metrics"
          aria-label={t("a11y.platformHighlights")}
        >
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">
              {t("welcome.metrics.sixMonthsTitle")}
            </strong>
            <span>{t("welcome.metrics.sixMonthsSub")}</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">
              {t("welcome.metrics.fourCurrenciesTitle")}
            </strong>
            <span>{t("welcome.metrics.fourCurrenciesSub")}</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">
              {t("welcome.metrics.threeModesTitle")}
            </strong>
            <span>{t("welcome.metrics.threeModesSub")}</span>
          </div>
          <div className="ll-landing-metric-item">
            <strong className="tabular-nums">
              {t("welcome.metrics.persistenceTitle")}
            </strong>
            <span>{t("welcome.metrics.persistenceSub")}</span>
          </div>
        </section>

        {/* ASYMMETRIC BENTO CAPABILITIES SECTION */}
        <section id="features" className="ll-landing-section">
          <div className="ll-landing-section-head">
            <p className="ll-landing-kicker">{t("welcome.coreKicker")}</p>
            <h2>{t("welcome.coreHeading")}</h2>
          </div>

          <div className="ll-landing-bento">
            {/* 01. WIDE CARD */}
            <article className="ll-landing-card span-2">
              <span className="ll-card-index">{t("welcome.cards.paceIndex")}</span>
              <h3>{t("welcome.cards.paceTitle")}</h3>
              <p>{t("welcome.cards.paceDesc")}</p>

              <div className="ll-structural-pace" aria-hidden="true">
                <div className="ll-structural-pace-row">
                  <span>{t("welcome.cards.spentToDate")}</span>
                  <strong className="tabular-nums">$1,420 / $2,200</strong>
                </div>
                <div className="ll-structural-track">
                  <div
                    className="ll-structural-fill"
                    style={{ width: "64%" }}
                  />
                </div>
                <div className="ll-structural-pace-foot">
                  <span>{t("welcome.cards.daysRemainingSample", { count: 11 })}</span>
                  <span className="income-text tabular-nums">
                    {t("welcome.cards.safeDailySpendSample", { amount: "$70.90" })}
                  </span>
                </div>
              </div>
            </article>

            {/* 02. COMPACT CARD */}
            <article className="ll-landing-card">
              <span className="ll-card-index">{t("welcome.cards.captureIndex")}</span>
              <h3>{t("welcome.cards.captureTitle")}</h3>
              <p>{t("welcome.cards.captureDesc")}</p>
              <div className="ll-structural-sample" aria-hidden="true">
                <div className="ll-structural-sample-row">
                  <span>“Lunch at Oak Bistro 24.50”</span>
                  <strong className="tabular-nums">-$24.50</strong>
                </div>
                <div className="ll-structural-sample-meta">
                  <span>{t("categories.foodDining")}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("dates.today")}</span>
                  <span aria-hidden="true">·</span>
                  <span className="accent-text">{t("welcome.cards.readyToSave")}</span>
                </div>
              </div>
            </article>

            {/* 03. COMPACT CARD */}
            <article className="ll-landing-card">
              <span className="ll-card-index">{t("welcome.cards.splitsIndex")}</span>
              <h3>{t("welcome.cards.splitsTitle")}</h3>
              <p>{t("welcome.cards.splitsDesc")}</p>
              <div className="ll-structural-sample" aria-hidden="true">
                <div className="ll-structural-sample-row">
                  <span>Alex → You</span>
                  <strong className="income-text tabular-nums">$70.00</strong>
                </div>
                <div className="ll-structural-sample-meta">
                  <span>{t("welcome.cards.exactSplitVerified")}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t("welcome.cards.oneTransferSettles")}</span>
                </div>
              </div>
            </article>

            {/* 04. WIDE CARD */}
            <article className="ll-landing-card span-2">
              <span className="ll-card-index">{t("welcome.cards.budgetsIndex")}</span>
              <h3>{t("welcome.cards.budgetsTitle")}</h3>
              <p>{t("welcome.cards.budgetsDesc")}</p>

              <div className="ll-structural-cols" aria-hidden="true">
                <div>
                  <span className="ll-mini-label">
                    {t("welcome.cards.recurringSchedule")}
                  </span>
                  <strong>{t("welcome.cards.recurringSample")}</strong>
                </div>
                <div>
                  <span className="ll-mini-label">
                    {t("welcome.cards.savingsPace")}
                  </span>
                  <strong className="income-text tabular-nums">
                    {t("welcome.cards.savingsPaceSample", { amount: "$340" })}
                  </strong>
                </div>
                <div>
                  <span className="ll-mini-label">
                    {t("welcome.cards.budgetIntegrity")}
                  </span>
                  <strong>{t("welcome.cards.budgetIntegritySample")}</strong>
                </div>
              </div>
            </article>

            {/* 05. WIDE CARD — MULTILINGUAL UI & VOICE SMART FILL */}
            <article className="ll-landing-card span-2">
              <span className="ll-card-index">
                {t("welcome.cards.multilingualIndex")}
              </span>
              <h3>{t("welcome.cards.multilingualTitle")}</h3>
              <p>{t("welcome.cards.multilingualDesc")}</p>

              <div className="ll-structural-voice">
                <div
                  className="ll-voice-demo-tabs"
                  role="tablist"
                  aria-label={t("a11y.voiceSampleTabs")}
                >
                  {VOICE_SAMPLE_IDS.map((sampleId) => (
                    <button
                      key={sampleId}
                      type="button"
                      role="tab"
                      aria-selected={voiceSampleId === sampleId}
                      className={`ll-voice-demo-tab ${
                        voiceSampleId === sampleId ? "active" : ""
                      }`}
                      onClick={() => setVoiceSampleId(sampleId)}
                    >
                      {t(`welcome.cards.voiceSamples.${sampleId}.tab`)}
                    </button>
                  ))}
                </div>

                <div className="ll-structural-voice-grid" role="tabpanel">
                  <div className="ll-structural-voice-col">
                    <span className="ll-mini-label">
                      {t("welcome.cards.spokenLabel")}
                    </span>
                    <strong className="ll-voice-spoken-quote">
                      {t(`welcome.cards.voiceSamples.${voiceSampleId}.spoken`)}
                    </strong>
                    <span className="ll-voice-meta-note">
                      {t(`welcome.cards.voiceSamples.${voiceSampleId}.note`)}
                    </span>
                  </div>

                  <div className="ll-structural-voice-col">
                    <span className="ll-mini-label">
                      {t("welcome.cards.extractedLabel", {
                        language: activeLanguageLabel,
                      })}
                    </span>
                    <div className="ll-structural-sample-row">
                      <strong>
                        {t("welcome.cards.extractedVegetablesTitle")}
                      </strong>
                      <strong className="tabular-nums">
                        {t(`welcome.cards.voiceSamples.${voiceSampleId}.amount`)}
                      </strong>
                    </div>
                    <div className="ll-structural-sample-meta">
                      <span>{t("categories.groceries")}</span>
                      <span aria-hidden="true">·</span>
                      <span className="accent-text">
                        {t("welcome.cards.readyToSave")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </article>

            {/* 06. COMPACT CARD — TEK INTELLIGENCE AI COACH */}
            <article className="ll-landing-card">
              <span className="ll-card-index">
                {t("welcome.cards.coachIndex")}
              </span>
              <h3>{t("welcome.cards.coachTitle")}</h3>
              <p>{t("welcome.cards.coachDesc")}</p>

              <div className="ll-structural-sample" aria-hidden="true">
                <div className="ll-structural-sample-row">
                  <span>{t("welcome.cards.coachSamplePrompt")}</span>
                </div>
                <div className="ll-coach-sample-lines">
                  <span className="ll-coach-sample-finding">
                    {t("welcome.cards.coachSampleFinding")}
                  </span>
                  <span className="income-text ll-coach-sample-action">
                    {t("welcome.cards.coachSampleAction")}
                  </span>
                </div>
                <div className="ll-structural-sample-meta">
                  <span>{t("welcome.cards.coachSampleMeta")}</span>
                </div>
              </div>
            </article>
          </div>
        </section>

        {/* INTERACTIVE WORKSPACE ARCHITECTURE EXPLORER */}
        <section id="architecture" className="ll-landing-section">
          <div className="ll-landing-section-head">
            <p className="ll-landing-kicker">{t("welcome.architectureKicker")}</p>
            <h2>{t("welcome.architectureHeading")}</h2>
          </div>

          <div className="ll-arch-panel">
            <div
              className="ll-arch-tabs"
              role="tablist"
              aria-label={t("a11y.modulesTablist")}
            >
              {workspaceModules.map((mod) => (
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
                  <span>{t("welcome.liveStructure")}</span>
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
            <h2>{t("welcome.ctaHeading")}</h2>
            <p>{t("welcome.ctaDesc")}</p>
          </div>
          <div className="ll-landing-cta-actions">
            <button
              type="button"
              className="ll-landing-primary-btn lg"
              onClick={handleLaunchDemo}
              disabled={demoLoading}
            >
              {isAuthenticated
                ? t("welcome.openDashboard")
                : demoLoading
                  ? t("welcome.loadingDemo")
                  : t("welcome.launchLiveDemo")}
              <ArrowRight size={17} aria-hidden="true" />
            </button>
            {!isAuthenticated && (
              <Link to="/login" className="ll-landing-secondary-btn">
                {t("nav.signIn")}
              </Link>
            )}
          </div>
        </section>
      </main>

      {/* QUIET FOOTER */}
      <footer className="ll-landing-footer">
        <div className="ll-landing-footer-inner">
          <span className="ll-landing-footer-brand">{t("app.name")}</span>
          <div className="ll-landing-footer-links">
            <a href="#features">{t("nav.features")}</a>
            <a href="#architecture">{t("nav.workspace")}</a>
            {!isAuthenticated ? (
              <>
                <Link to="/login">{t("nav.signIn")}</Link>
                <Link to="/register">{t("nav.createAccount")}</Link>
              </>
            ) : (
              <Link to="/">{t("nav.dashboard")}</Link>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default Welcome;
