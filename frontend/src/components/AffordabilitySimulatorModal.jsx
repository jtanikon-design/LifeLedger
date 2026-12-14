import { useState } from "react";
import {
  X,
  Calculator,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  OctagonAlert,
  Target,
  Activity,
} from "lucide-react";

import API from "../services/api";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import { translateCategory } from "../utils/localeFormat";

function AffordabilitySimulatorModal({ open, onClose }) {
  const { formatCurrency, currency, lifestyleConfig } = useFinance();
  const { t } = useLanguage();

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState(
    lifestyleConfig.transactionCategories?.[0] || "Shopping"
  );
  const [isRecurring, setIsRecurring] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  if (!open) return null;

  const handleSimulate = async (e) => {
    e.preventDefault();
    setError("");
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
      setError(t("simulator.invalidAmount"));
      return;
    }

    setLoading(true);
    try {
      const res = await API.post("/insights/simulate-purchase", {
        title: title.trim() || "Planned Purchase",
        amount: num,
        isRecurring,
        category,
      });

      if (res.data?.success && res.data.simulation) {
        setResult(res.data.simulation);
      } else {
        setError(res.data?.message || t("simulator.failed"));
      }
    } catch (err) {
      setError(err.response?.data?.message || t("simulator.failed"));
    } finally {
      setLoading(false);
    }
  };

  const VerdictIcon =
    result?.verdictTone === "danger"
      ? OctagonAlert
      : result?.verdictTone === "warning"
        ? AlertTriangle
        : ShieldCheck;

  const localizedVerdict = result
    ? result.verdictTone === "danger"
      ? t("simulator.verdicts.danger")
      : result.verdictTone === "warning"
        ? t("simulator.verdicts.warning")
        : t("simulator.verdicts.safe")
    : "";

  const localizedRecommendation = (() => {
    if (!result) return "";
    if (result.verdictTone === "safe") {
      return t("simulator.recommendations.safe");
    }
    if (result.verdictTone === "warning") {
      if (result.budgetImpact?.budgetName && Number(result.budgetImpact?.projectedPct) >= 80) {
        return t("simulator.recommendations.warningBudget", {
          budget: result.budgetImpact.budgetName,
          percent: result.budgetImpact.projectedPct,
        });
      }
      return t("simulator.recommendations.warningCushion", {
        days: result.goalDelayDays || 0,
      });
    }
    if (result.verdictTone === "danger") {
      return t("simulator.recommendations.danger", {
        percent: result.safeProbability ?? 0,
        days: result.goalDelayDays || 30,
      });
    }
    return result.recommendedAction || "";
  })();

  return (
    <div className="tek-modal-overlay" onClick={() => !loading && onClose()}>
      <div
        className="tek-modal bento-modal-wide bento-sim-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tek-modal-heading">
          <div>
            <span className="tek-section-label">{t("simulator.eyebrow")}</span>
            <h2>{t("simulator.title")}</h2>
          </div>

          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !loading && onClose()}
            aria-label={t("a11y.closeSimulator")}
            disabled={loading}
          >
            <X size={20} />
          </button>
        </div>

        <p className="bento-modal-desc">{t("simulator.description")}</p>

        <form onSubmit={handleSimulate} className="bento-sim-form">
          {error && <p className="tek-form-error">{error}</p>}

          <div className="bento-split-form-row">
            <label>
              <span>{t("simulator.itemLabel")}</span>
              <input
                type="text"
                placeholder={t("simulator.itemPlaceholder")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={loading}
              />
            </label>

            <label>
              <span>{t("simulator.costLabel", { currency: currency || "USD" })}</span>
              <input
                type="number"
                step="any"
                min="0.01"
                placeholder={t("simulator.costPlaceholder")}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={loading}
                required
              />
            </label>
          </div>

          <div className="bento-split-form-row">
            <label>
              <span>{t("simulator.categoryLabel")}</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={loading}
              >
                {(
                  lifestyleConfig.transactionCategories || [
                    "Shopping",
                    "Travel",
                    "Food & Dining",
                    "Other",
                  ]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, t)}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span>{t("simulator.cadenceLabel")}</span>
              <div className="bento-sim-cadence-toggle" role="group">
                <button
                  type="button"
                  className={!isRecurring ? "active" : ""}
                  onClick={() => setIsRecurring(false)}
                  disabled={loading}
                >
                  {t("simulator.oneTime")}
                </button>
                <button
                  type="button"
                  className={isRecurring ? "active" : ""}
                  onClick={() => setIsRecurring(true)}
                  disabled={loading}
                >
                  {t("simulator.monthly")}
                </button>
              </div>
            </label>
          </div>

          <button
            type="submit"
            className="tek-add-button tek-submit-button"
            disabled={loading}
          >
            <Calculator size={16} />
            {loading ? t("simulator.runningButton") : t("simulator.runButton")}
          </button>
        </form>

        {result && (
          <div className="bento-sim-result">
            <div className={`bento-sim-verdict ${result.verdictTone}`}>
              <div className="bento-sim-verdict-left">
                <VerdictIcon size={20} />
                <div>
                  <strong>{localizedVerdict || result.verdict}</strong>
                  <span>{localizedRecommendation}</span>
                </div>
              </div>
              <div className="bento-sim-prob ll-tabular">
                <strong>{result.safeProbability}%</strong>
                <small>{t("simulator.safeOdds")}</small>
              </div>
            </div>

            <div className="bento-sim-metrics">
              <div className="bento-sim-metric-box">
                <span>
                  <Activity size={13} /> {t("simulator.projectedMedian")}
                </span>
                <strong className="ll-tabular">
                  {formatCurrency(result.projectedMedianBalance)}
                </strong>
                <small className="ll-tabular">
                  {t("simulator.worstCaseP10", {
                    amount: formatCurrency(result.worstCaseP10Balance),
                  })}
                </small>
              </div>

              <div className="bento-sim-metric-box">
                <span>
                  <Target size={13} /> {t("simulator.savingsGoalImpact")}
                </span>
                <strong className="ll-tabular">
                  {result.topGoalName
                    ? t("simulator.goalDelayDays", { days: result.goalDelayDays })
                    : t("simulator.noActiveGoal")}
                </strong>
                <small>
                  {result.topGoalName
                    ? t("simulator.delayOnGoal", { name: result.topGoalName })
                    : t("simulator.createGoalHint")}
                </small>
              </div>

              <div className="bento-sim-metric-box">
                <span>
                  <Sparkles size={13} />{" "}
                  {result.isRecurring
                    ? t("simulator.annualizedCost")
                    : t("simulator.budgetImpact")}
                </span>
                <strong className="ll-tabular">
                  {result.isRecurring
                    ? `${formatCurrency(result.annualizedCost)}${t("dates.perYear")}`
                    : result.budgetImpact
                      ? t("simulator.percentUsed", {
                          percent: result.budgetImpact.projectedPct,
                        })
                      : t("simulator.noMatchingCap")}
                </strong>
                <small>
                  {result.isRecurring
                    ? t("simulator.monthlyRecurring", {
                        amount: formatCurrency(result.amount),
                      })
                    : result.budgetImpact
                      ? t("simulator.budgetCapDetail", {
                          name: result.budgetImpact.budgetName,
                          limit: formatCurrency(result.budgetImpact.limit),
                        })
                      : t("simulator.unbudgetedCategory")}
                </small>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default AffordabilitySimulatorModal;
