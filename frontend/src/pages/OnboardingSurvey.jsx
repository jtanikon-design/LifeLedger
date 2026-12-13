import { useState } from "react";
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

const SURVEY_STEPS = [
  {
    key: "incomeSource",
    title: "How does your money usually come in?",
    subtitle: "Helps our model calibrate your cash-flow runway and income rhythm.",
    options: [
      {
        value: "salary",
        label: "Steady salary or paycheck",
        hint: "Regular monthly or bi-weekly income",
      },
      {
        value: "allowance",
        label: "Allowance, stipend, or part-time",
        hint: "Fixed monthly pool to stretch smartly",
      },
      {
        value: "freelance",
        label: "Freelance or variable income",
        hint: "Project-based or irregular inflows",
      },
      {
        value: "pooled",
        label: "Combined household or shared pool",
        hint: "Joint income covering recurring bills",
      },
    ],
  },
  {
    key: "moneyCircle",
    title: "Who do you typically manage money with?",
    subtitle: "Shapes your default categories and whether group tools sit front and center.",
    options: [
      {
        value: "solo",
        label: "Just myself",
        hint: "Full control over personal cash flow & goals",
      },
      {
        value: "roommates",
        label: "Roommates or campus friends",
        hint: "Frequent shared groceries, rent, and hangouts",
      },
      {
        value: "family",
        label: "Partner or family household",
        hint: "Essentials, utilities, and shared milestones",
      },
      {
        value: "event_crew",
        label: "Trip group or celebration crew",
        hint: "Coordinating bookings, dinners, and fair splits",
      },
    ],
  },
  {
    key: "primaryGoal",
    title: "What matters most to you right now?",
    subtitle: "Determines which metrics and dashboard insights get top billing.",
    options: [
      {
        value: "build_wealth",
        label: "Grow savings & hit big goals",
        hint: "Maximize savings rate and track targets",
      },
      {
        value: "stretch_daily",
        label: "Stay under a daily spending cap",
        hint: "Know exactly how much is safe to spend today",
      },
      {
        value: "balance_household",
        label: "Balance essentials vs. lifestyle",
        hint: "Keep fixed bills, groceries, and savings healthy",
      },
      {
        value: "coordinate_splits",
        label: "Track who owes whom cleanly",
        hint: "Settle shared bills with minimum transfers",
      },
    ],
  },
  {
    key: "splitFrequency",
    title: "How often do you split bills with others?",
    subtitle: "Calibrates the weight placed on group settlement features.",
    options: [
      {
        value: "rarely",
        label: "Rarely",
        hint: "Almost all expenses are solo",
      },
      {
        value: "sometimes",
        label: "A few times a month",
        hint: "Occasional dinners or outings",
      },
      {
        value: "weekly",
        label: "Every week",
        hint: "Regular shared rides, meals, or utilities",
      },
      {
        value: "constantly",
        label: "Constantly (trips & events)",
        hint: "Managing an active shared group tab",
      },
    ],
  },
  {
    key: "guardrailStyle",
    title: "Which dashboard guardrail helps you stay on track?",
    subtitle: "Our ML model combines this with your answers to curate your dashboard widget.",
    options: [
      {
        value: "category_caps",
        label: "Monthly category budgets",
        hint: "Clear spending caps for food, shopping & bills",
      },
      {
        value: "daily_cap",
        label: "Daily safe-to-spend limit",
        hint: "Dynamic daily allowance based on days left",
      },
      {
        value: "rule_50_30_20",
        label: "50 / 30 / 20 allocation tracker",
        hint: "Automatic essentials, lifestyle & savings split",
      },
      {
        value: "group_pool",
        label: "Live group splits & settlements",
        hint: "Instant view of shared spend and who owes whom",
      },
    ],
  },
];

function OnboardingSurvey() {
  const navigate = useNavigate();
  const { currency, curatedProfile, submitSurvey } = useFinance();

  const [stepIndex, setStepIndex] = useState(0);
  const [selectedCurrency, setSelectedCurrency] = useState(currency || "USD");
  const [answers, setAnswers] = useState(() => curatedProfile?.answers || {});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);

  const currentStep = SURVEY_STEPS[stepIndex];
  const progressPct = ((stepIndex + 1) / SURVEY_STEPS.length) * 100;

  const handleSelectOption = async (value) => {
    const nextAnswers = {
      ...answers,
      [currentStep.key]: value,
    };
    setAnswers(nextAnswers);

    if (stepIndex < SURVEY_STEPS.length - 1) {
      setStepIndex((prev) => prev + 1);
      return;
    }

    // Final step -> run backend ML classifier
    setSubmitting(true);
    const response = await submitSurvey({
      answers: nextAnswers,
      currency: selectedCurrency,
      skip: false,
    });
    setSubmitting(false);

    if (response?.curatedProfile) {
      setResult(response.curatedProfile);
    }
  };

  const handleSkip = async () => {
    setSubmitting(true);
    await submitSurvey({ currency: selectedCurrency, skip: true });
    setSubmitting(false);
    navigate("/");
  };

  return (
    <div className="auth-page survey-page">
      <div className="auth-card survey-card">
        <div className="survey-top-bar">
          <span className="bento-brand-word survey-wordmark">
            LifeLedger
            <span className="bento-brand-underline" aria-hidden="true" />
          </span>

          {!result && (
            <button
              type="button"
              className="survey-skip-btn"
              onClick={handleSkip}
              disabled={submitting}
            >
              Skip for now
            </button>
          )}
        </div>

        {!result ? (
          <>
            <div className="survey-progress-meta">
              <span>
                Step {stepIndex + 1} of {SURVEY_STEPS.length} · Financial DNA Check
              </span>
              <span className="ll-tabular">{Math.round(progressPct)}%</span>
            </div>
            <div className="bento-bar-track survey-progress-track">
              <div
                className="bento-bar-fill"
                style={{ width: `${progressPct}%`, background: "#ff5226" }}
              />
            </div>

            {stepIndex === 0 && (
              <div className="survey-currency-row">
                <span>Preferred currency</span>
                <div className="survey-currency-pills" role="group" aria-label="Currency">
                  {[
                    { code: "USD", label: "$ USD" },
                    { code: "INR", label: "₹ INR" },
                    { code: "EUR", label: "€ EUR" },
                    { code: "GBP", label: "£ GBP" },
                  ].map((item) => (
                    <button
                      key={item.code}
                      type="button"
                      className={selectedCurrency === item.code ? "active" : ""}
                      onClick={() => setSelectedCurrency(item.code)}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="survey-question-block" key={currentStep.key}>
              <h2>{currentStep.title}</h2>
              <p className="survey-subtitle">{currentStep.subtitle}</p>

              <div className="survey-options-grid">
                {currentStep.options.map((option) => {
                  const isChosen = answers[currentStep.key] === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      className={`survey-option-card ${isChosen ? "selected" : ""}`}
                      onClick={() => handleSelectOption(option.value)}
                      disabled={submitting}
                    >
                      <div className="survey-option-copy">
                        <strong>{option.label}</strong>
                        <span>{option.hint}</span>
                      </div>
                      <span className="survey-option-arrow" aria-hidden="true">
                        {isChosen ? <Check size={16} /> : <ArrowRight size={16} />}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="survey-footer-nav">
              {stepIndex > 0 ? (
                <button
                  type="button"
                  className="bento-small-pill-btn"
                  onClick={() => setStepIndex((prev) => prev - 1)}
                  disabled={submitting}
                >
                  <ArrowLeft size={14} /> Back
                </button>
              ) : (
                <span className="survey-footnote">
                  <Brain size={14} /> Tailors layout, widgets &amp; categories automatically
                </span>
              )}

              {submitting && (
                <span className="survey-analyzing">
                  Running profile classifier...
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="survey-result-view">
            <div className="survey-result-kicker">
              <Sparkles size={15} /> ML Profile Match ·{" "}
              <strong className="ll-tabular">{result.confidence}% confidence</strong>
            </div>

            <h2 className="survey-result-title">{result.archetypeName}</h2>
            <p className="survey-subtitle">{result.tagline}</p>

            <div className="survey-traits-box">
              <div className="survey-traits-head">
                <Sliders size={14} /> Top behavioral signals detected
              </div>
              <div className="survey-traits-list">
                {(result.topTraits || []).map((trait) => (
                  <div key={trait.key} className="survey-trait-row">
                    <div className="survey-trait-top">
                      <span>{trait.label}</span>
                      <strong className="ll-tabular">{trait.score}%</strong>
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
                <span>Dashboard widget</span>
                <strong>{result.focusWidgetLabel}</strong>
              </div>
              <div>
                <span>Secondary tendency</span>
                <strong>{result.secondaryArchetype}</strong>
              </div>
            </div>

            <div className="survey-result-actions">
              <button
                type="button"
                className="bento-accent-btn survey-launch-btn"
                onClick={() => navigate("/")}
              >
                Open my curated workspace <ArrowRight size={16} />
              </button>

              <button
                type="button"
                className="survey-skip-btn"
                onClick={() => {
                  setResult(null);
                  setStepIndex(0);
                }}
              >
                Adjust answers
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default OnboardingSurvey;
