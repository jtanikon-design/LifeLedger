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

function AffordabilitySimulatorModal({ open, onClose }) {
  const { formatCurrency, currency, lifestyleConfig } = useFinance();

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
      setError("Enter a purchase amount greater than 0.");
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
        setError(res.data?.message || "Could not run simulation.");
      }
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to run affordability simulation right now."
      );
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

  return (
    <div className="tek-modal-overlay" onClick={() => !loading && onClose()}>
      <div
        className="tek-modal bento-modal-wide bento-sim-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tek-modal-heading">
          <div>
            <span className="tek-section-label">MONTE CARLO SIMULATOR · 1,000 TRIALS</span>
            <h2>Can I afford this?</h2>
          </div>

          <button
            type="button"
            className="tek-modal-close"
            onClick={() => !loading && onClose()}
            aria-label="Close simulator"
            disabled={loading}
          >
            <X size={20} />
          </button>
        </div>

        <p className="bento-modal-desc">
          Simulates 1,000 cash-flow paths from your actual spending volatility to show safe-buy odds, budget impact, and goal delay before you spend.
        </p>

        <form onSubmit={handleSimulate} className="bento-sim-form">
          {error && <p className="tek-form-error">{error}</p>}

          <div className="bento-split-form-row">
            <label>
              <span>Item or plan</span>
              <input
                type="text"
                placeholder="e.g. MacBook Air or Weekend Trip"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={loading}
              />
            </label>

            <label>
              <span>Cost ({currency || "USD"})</span>
              <input
                type="number"
                step="any"
                min="0.01"
                placeholder="e.g. 650"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={loading}
                required
              />
            </label>
          </div>

          <div className="bento-split-form-row">
            <label>
              <span>Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                disabled={loading}
              >
                {(lifestyleConfig.transactionCategories || ["Shopping", "Travel", "Food & Dining", "Other"]).map(
                  (cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  )
                )}
              </select>
            </label>

            <label>
              <span>Payment cadence</span>
              <div className="bento-sim-cadence-toggle" role="group">
                <button
                  type="button"
                  className={!isRecurring ? "active" : ""}
                  onClick={() => setIsRecurring(false)}
                  disabled={loading}
                >
                  One-time
                </button>
                <button
                  type="button"
                  className={isRecurring ? "active" : ""}
                  onClick={() => setIsRecurring(true)}
                  disabled={loading}
                >
                  Monthly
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
            {loading ? "Running 1,000 simulations..." : "Run affordability check"}
          </button>
        </form>

        {result && (
          <div className="bento-sim-result">
            <div className={`bento-sim-verdict ${result.verdictTone}`}>
              <div className="bento-sim-verdict-left">
                <VerdictIcon size={20} />
                <div>
                  <strong>{result.verdict}</strong>
                  <span>{result.recommendedAction}</span>
                </div>
              </div>
              <div className="bento-sim-prob ll-tabular">
                <strong>{result.safeProbability}%</strong>
                <small>Safe odds</small>
              </div>
            </div>

            <div className="bento-sim-metrics">
              <div className="bento-sim-metric-box">
                <span>
                  <Activity size={13} /> Projected median balance
                </span>
                <strong className="ll-tabular">
                  {formatCurrency(result.projectedMedianBalance)}
                </strong>
                <small className="ll-tabular">
                  Worst-case (P10): {formatCurrency(result.worstCaseP10Balance)}
                </small>
              </div>

              <div className="bento-sim-metric-box">
                <span>
                  <Target size={13} /> Savings goal impact
                </span>
                <strong className="ll-tabular">
                  {result.topGoalName ? `+${result.goalDelayDays} days` : "No active goal"}
                </strong>
                <small>
                  {result.topGoalName
                    ? `Delay on "${result.topGoalName}"`
                    : "Create a goal to measure delay"}
                </small>
              </div>

              <div className="bento-sim-metric-box">
                <span>
                  <Sparkles size={13} />{" "}
                  {result.isRecurring ? "Annualized cost" : "Budget impact"}
                </span>
                <strong className="ll-tabular">
                  {result.isRecurring
                    ? `${formatCurrency(result.annualizedCost)}/yr`
                    : result.budgetImpact
                      ? `${result.budgetImpact.projectedPct}% used`
                      : "No matching cap"}
                </strong>
                <small>
                  {result.isRecurring
                    ? `${formatCurrency(result.amount)}/mo recurring`
                    : result.budgetImpact
                      ? `${result.budgetImpact.budgetName} (${formatCurrency(result.budgetImpact.limit)} cap)`
                      : "Unbudgeted category"}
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
