import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Brain,
  Check,
  Sparkles,
  Sliders,
} from "lucide-react";

import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import {
  formatPercent,
  translatePersonaField,
  translatePersonaName,
  translatePersonaTrait,
  translatePersonaWidget,
} from "../utils/localeFormat";

const LANGUAGE_CODES = ["en-IN", "te-IN", "hi-IN"];

const CURRENCY_OPTIONS = [
  { code: "USD", label: "$ USD" },
  { code: "INR", label: "₹ INR" },
  { code: "EUR", label: "€ EUR" },
  { code: "GBP", label: "£ GBP" },
];

const SURVEY_STEPS = [
  {
    key: "incomeSource",
    options: ["salary", "allowance", "freelance", "pooled"],
  },
  {
    key: "moneyCircle",
    options: ["solo", "roommates", "family", "event_crew"],
  },
  {
    key: "primaryGoal",
    options: ["build_wealth", "stretch_daily", "balance_household", "coordinate_splits"],
  },
  {
    key: "splitFrequency",
    options: ["rarely", "sometimes", "weekly", "constantly"],
  },
  {
    key: "guardrailStyle",
    options: ["category_caps", "daily_cap", "rule_50_30_20", "group_pool"],
  },
];

function OnboardingSurvey() {
  const navigate = useNavigate();
  const { currency, curatedProfile, submitSurvey } = useFinance();
  const { language, locale, setLanguage, isHydrating, t } = useLanguage();

  const [stepIndex, setStepIndex] = useState(0);
  const [manualCurrency, setManualCurrency] = useState(null);
  const [languageExplicitlySelected, setLanguageExplicitlySelected] = useState(false);
  const [answers, setAnswers] = useState(() => curatedProfile?.answers || {});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [result, setResult] = useState(null);
  const lastLanguagePromiseRef = useRef(null);

  const selectedCurrency = manualCurrency || currency || "USD";
  const currentStep = SURVEY_STEPS[stepIndex];
  const progressPct = ((stepIndex + 1) / SURVEY_STEPS.length) * 100;

  const handleLanguageSelect = (langCode) => {
    setLanguageExplicitlySelected(true);
    lastLanguagePromiseRef.current = Promise.resolve(setLanguage(langCode)).catch(() => {});
  };

  const buildLanguagePayload = () => {
    if (languageExplicitlySelected || !isHydrating) {
      return { language };
    }
    return {};
  };

  const handleSelectOption = async (value) => {
    setSubmitError("");
    const nextAnswers = {
      ...answers,
      [currentStep.key]: value,
    };
    setAnswers(nextAnswers);

    if (stepIndex < SURVEY_STEPS.length - 1) {
      setStepIndex((prev) => prev + 1);
      return;
    }

    // Final step -> wait for any in-flight language save, then run backend ML classifier
    setSubmitting(true);
    if (lastLanguagePromiseRef.current) {
      await lastLanguagePromiseRef.current;
    }
    const response = await submitSurvey({
      answers: nextAnswers,
      currency: selectedCurrency,
      ...buildLanguagePayload(),
      skip: false,
    });
    setSubmitting(false);

    if (response?.curatedProfile) {
      setResult(response.curatedProfile);
    } else {
      setSubmitError(t("onboarding.submitFailed"));
    }
  };

  const handleSkip = async () => {
    setSubmitError("");
    setSubmitting(true);
    if (lastLanguagePromiseRef.current) {
      await lastLanguagePromiseRef.current;
    }
    await submitSurvey({
      currency: selectedCurrency,
      ...buildLanguagePayload(),
      skip: true,
    });
    setSubmitting(false);
    navigate("/");
  };

  const localizedArchetypeName = result
    ? translatePersonaField(result.lifestyleMode, "name", t, result.archetypeName)
    : "";
  const localizedTagline = result
    ? translatePersonaField(result.lifestyleMode, "tagline", t, result.tagline)
    : "";
  const localizedFocusWidget = result
    ? translatePersonaWidget(result.focusWidget, t, result.focusWidgetLabel)
    : "";
  const localizedSecondaryArchetype = result
    ? translatePersonaName(result.secondaryArchetype, t, result.secondaryArchetype)
    : "";

  return (
    <div className="auth-page survey-page">
      <div className="auth-card survey-card">
        <div className="survey-top-bar">
          <span className="bento-brand-word survey-wordmark">
            {t("app.name")}
            <span className="bento-brand-underline" aria-hidden="true" />
          </span>

          {!result && (
            <button
              type="button"
              className="survey-skip-btn"
              onClick={handleSkip}
              disabled={submitting}
            >
              {t("onboarding.skipForNow")}
            </button>
          )}
        </div>

        {!result ? (
          <>
            <div className="survey-progress-meta">
              <span>
                {t("onboarding.stepProgress", {
                  current: stepIndex + 1,
                  total: SURVEY_STEPS.length,
                })}
              </span>
              <span className="ll-tabular">
                {formatPercent(Math.round(progressPct), locale)}
              </span>
            </div>
            <div className="bento-bar-track survey-progress-track">
              <div
                className="bento-bar-fill"
                style={{ width: `${progressPct}%`, background: "#ff5226" }}
              />
            </div>

            <div className="survey-currency-row survey-language-row">
              <span>{t("onboarding.preferredLanguage")}</span>
              <div
                className="survey-currency-pills"
                role="group"
                aria-label={t("onboarding.preferredLanguage")}
              >
                {LANGUAGE_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    className={language === code ? "active" : ""}
                    aria-pressed={language === code}
                    onClick={() => handleLanguageSelect(code)}
                    disabled={submitting}
                  >
                    {t(`onboarding.languageOptions.${code}`)}
                  </button>
                ))}
              </div>
            </div>

            {stepIndex === 0 && (
              <div className="survey-currency-row">
                <span>{t("onboarding.preferredCurrency")}</span>
                <div
                  className="survey-currency-pills"
                  role="group"
                  aria-label={t("onboarding.preferredCurrency")}
                >
                  {CURRENCY_OPTIONS.map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={selectedCurrency === item.code ? "active" : ""}
                      aria-pressed={selectedCurrency === item.code}
                      onClick={() => setManualCurrency(item.code)}
                      disabled={submitting}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="survey-question-block" key={currentStep.key}>
              <h2>{t(`onboarding.steps.${currentStep.key}.title`)}</h2>
              <p className="survey-subtitle">
                {t(`onboarding.steps.${currentStep.key}.subtitle`)}
              </p>

              <div className="survey-options-grid">
                {currentStep.options.map((optionValue) => {
                  const isChosen = answers[currentStep.key] === optionValue;
                  return (
                    <button
                      key={optionValue}
                      type="button"
                      className={`survey-option-card ${isChosen ? "selected" : ""}`}
                      onClick={() => handleSelectOption(optionValue)}
                      disabled={submitting}
                    >
                      <div className="survey-option-copy">
                        <strong>
                          {t(`onboarding.steps.${currentStep.key}.${optionValue}.label`)}
                        </strong>
                        <span>
                          {t(`onboarding.steps.${currentStep.key}.${optionValue}.hint`)}
                        </span>
                      </div>
                      <span className="survey-option-arrow" aria-hidden="true">
                        {isChosen ? <Check size={16} /> : <ArrowRight size={16} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {submitError && (
              <p className="auth-error" role="alert" style={{ marginTop: 14 }}>
                {submitError}
              </p>
            )}

            <div className="survey-footer-nav">
              {stepIndex > 0 ? (
                <button
                  type="button"
                  className="bento-small-pill-btn"
                  onClick={() => setStepIndex((prev) => prev - 1)}
                  disabled={submitting}
                >
                  <ArrowLeft size={14} aria-hidden="true" /> {t("common.back")}
                </button>
              ) : (
                <span className="survey-footnote">
                  <Brain size={14} aria-hidden="true" /> {t("onboarding.footnote")}
                </span>
              )}

              {submitting && (
                <span className="survey-analyzing">{t("onboarding.analyzing")}</span>
              )}
            </div>
          </>
        ) : (
          <div className="survey-result-view">
            <div className="survey-result-kicker">
              <Sparkles size={15} aria-hidden="true" /> {t("onboarding.matchKicker")}{" "}
              <strong className="ll-tabular">
                {t("onboarding.confidence", { percent: result.confidence })}
              </strong>
            </div>

            <h2 className="survey-result-title">{localizedArchetypeName}</h2>
            <p className="survey-subtitle">{localizedTagline}</p>

            <div className="survey-traits-box">
              <div className="survey-traits-head">
                <Sliders size={14} aria-hidden="true" /> {t("onboarding.topSignals")}
              </div>
              <div className="survey-traits-list">
                {(result.topTraits || []).map((trait) => (
                  <div key={trait.key} className="survey-trait-row">
                    <div className="survey-trait-top">
                      <span>{translatePersonaTrait(trait.key, t, trait.label)}</span>
                      <strong className="ll-tabular">
                        {formatPercent(trait.score, locale)}
                      </strong>
                    </div>
                    <div className="bento-bar-track">
                      <div
                        className="bento-bar-fill"
                        style={{
                          width: `${trait.score}%`,
                          background: result.accentColor || "#ff5226",
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="survey-curation-summary">
              <div>
                <span>{t("onboarding.dashboardWidget")}</span>
                <strong>{localizedFocusWidget}</strong>
              </div>
              <div>
                <span>{t("onboarding.secondaryTendency")}</span>
                <strong>{localizedSecondaryArchetype}</strong>
              </div>
            </div>

            <div className="survey-result-actions">
              <button
                type="button"
                className="bento-accent-btn survey-launch-btn"
                onClick={() => navigate("/")}
              >
                {t("onboarding.openWorkspace")}{" "}
                <ArrowRight size={16} aria-hidden="true" />
              </button>

              <button
                type="button"
                className="survey-skip-btn"
                onClick={() => {
                  setResult(null);
                  setStepIndex(0);
                }}
              >
                {t("onboarding.adjustAnswers")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default OnboardingSurvey;
