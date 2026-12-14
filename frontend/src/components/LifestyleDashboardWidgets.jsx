import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Plus,
  Users,
  ArrowRight,
  Target,
  Wallet,
  CheckCircle2,
} from "lucide-react";

import API from "../services/api";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import { classifyFamilyExpenseBucket } from "../config/lifestyles";
import { parseTransactionDate } from "../utils/budgetCategories";

const PRESET_LABEL_KEYS = {
  "Coffee / Snack": "dashboard.widgets.presets.coffeeSnack",
  Transit: "dashboard.widgets.presets.transit",
  Groceries: "dashboard.widgets.presets.groceries",
  "Campus Canteen": "dashboard.widgets.presets.campusCanteen",
  "Textbooks & Print": "dashboard.widgets.presets.textbooksPrint",
  "Bus / Metro Pass": "dashboard.widgets.presets.busMetroPass",
  "Hostel / PG": "dashboard.widgets.presets.hostelPg",
  "Allowance / Stipend": "dashboard.widgets.presets.allowanceStipend",
  "Venue & Stay": "dashboard.widgets.presets.venueStay",
  "Brunch & Drinks": "dashboard.widgets.presets.brunchDrinks",
  "Decor & Props": "dashboard.widgets.presets.decorProps",
  "Spa & Activity": "dashboard.widgets.presets.spaActivity",
  "Squad Contribution": "dashboard.widgets.presets.squadContribution",
};

function getTodayIso() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
}

/* =========================================================
   SEMICIRCLE FINANCIAL HEALTH GAUGE (BOTTOM-RIGHT)
========================================================= */
export { default as FinancialHealthGauge } from "./FinancialHealthGauge3D";

/* =========================================================
   ML-CURATED FOCUS PANEL
   Dynamically renders the highest-value guardrail widget for
   this user's ML profile:
     - daily_runway: Safe-to-spend daily cap + quick campus log
     - family_50_30_20: Essentials / Lifestyle / Savings split
     - live_splits_hub: Real database-backed Group Splits summary
     - budget_radar: Active monthly category budget caps
========================================================= */
export function LifestyleFocusPanel({
  lifestyleMode,
  dashboardData,
  budgetAlerts,
}) {
  const navigate = useNavigate();
  const { t } = useLanguage();
  const {
    transactions,
    balance,
    formatCurrency,
    addTransaction,
    lifestyleConfig,
    curatedProfile,
  } = useFinance();

  // Resolve active focus widget from ML curated profile or fallback mode
  const activeWidget = useMemo(() => {
    if (curatedProfile?.focusWidget) return curatedProfile.focusWidget;
    if (lifestyleMode === "student") return "daily_runway";
    if (lifestyleMode === "family") return "family_50_30_20";
    if (lifestyleMode === "bachelorette") return "live_splits_hub";
    return "budget_radar";
  }, [curatedProfile?.focusWidget, lifestyleMode]);

  // Quick-Log state (Daily Runway widget)
  const [activePreset, setActivePreset] = useState(null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickAmount, setQuickAmount] = useState("");
  const [quickCategory, setQuickCategory] = useState("");
  const [quickType, setQuickType] = useState("expense");
  const [savingQuick, setSavingQuick] = useState(false);

  // Live Group Splits state (fetched from real /api/splits)
  const [splitsSummary, setSplitsSummary] = useState(null);

  useEffect(() => {
    if (activeWidget !== "live_splits_hub") return undefined;
    let active = true;
    API.get("/splits")
      .then((res) => {
        if (active && res.data?.success) {
          setSplitsSummary(res.data);
        }
      })
      .catch(() => {
        // Non-blocking fallback
      });
    return () => {
      active = false;
    };
  }, [activeWidget]);

  // Family 50/30/20 computation
  const familyAllocation = useMemo(() => {
    const now = new Date();
    const monthTx = (Array.isArray(transactions) ? transactions : []).filter((tx) => {
      const d = parseTransactionDate(tx.date);
      return (
        d &&
        d.getFullYear() === now.getFullYear() &&
        d.getMonth() === now.getMonth()
      );
    });

    let essentials = 0;
    let lifestyle = 0;
    monthTx.forEach((tx) => {
      if (String(tx.type || "").toLowerCase() !== "expense") return;
      if (classifyFamilyExpenseBucket(tx.category) === "essentials") {
        essentials += Number(tx.amount) || 0;
      } else {
        lifestyle += Number(tx.amount) || 0;
      }
    });

    const savings = Math.max(
      0,
      dashboardData.monthlyIncome - dashboardData.monthlyExpenses
    );
    const base =
      dashboardData.monthlyIncome > 0
        ? dashboardData.monthlyIncome
        : essentials + lifestyle + savings;
    const pct = (v) => (base > 0 ? Math.round((v / base) * 100) : 0);

    return {
      essentials,
      lifestyle,
      savings,
      essentialsPct: pct(essentials),
      lifestylePct: pct(lifestyle),
      savingsPct: pct(savings),
    };
  }, [transactions, dashboardData.monthlyIncome, dashboardData.monthlyExpenses]);

  const dailyQuickPresets =
    lifestyleConfig.quickPresets && lifestyleConfig.quickPresets.length > 0
      ? lifestyleConfig.quickPresets.slice(0, 4)
      : [
          {
            label: "Coffee / Snack",
            title: "Coffee & Snack",
            type: "expense",
            category: "Food & Dining",
            suggestedAmount: 12,
          },
          {
            label: "Transit",
            title: "Daily Commute",
            type: "expense",
            category: "Transport",
            suggestedAmount: 15,
          },
          {
            label: "Groceries",
            title: "Quick Groceries",
            type: "expense",
            category: "Food & Dining",
            suggestedAmount: 45,
          },
        ];

  const getLocalizedPresetLabel = (rawLabel) => {
    const key = PRESET_LABEL_KEYS[rawLabel];
    return key ? t(key) : rawLabel;
  };

  const openPreset = (preset) => {
    setActivePreset(preset.label);
    setQuickTitle(getLocalizedPresetLabel(preset.label));
    setQuickAmount(String(preset.suggestedAmount));
    setQuickCategory(preset.category);
    setQuickType(preset.type);
  };

  const handleQuickLogSubmit = async (e) => {
    e.preventDefault();
    const numericAmount = Number(quickAmount);
    if (!quickTitle.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      return;
    }

    setSavingQuick(true);
    const saved = await addTransaction({
      title: quickTitle.trim(),
      amount: numericAmount,
      type: quickType,
      category: quickCategory || lifestyleConfig.transactionCategories[0] || "Other",
      date: getTodayIso(),
    });
    setSavingQuick(false);

    if (saved) {
      setActivePreset(null);
      setQuickTitle("");
      setQuickAmount("");
    }
  };

  // 1. DAILY SAFE-TO-SPEND RUNWAY WIDGET
  if (activeWidget === "daily_runway") {
    const now = new Date();
    const totalDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, totalDays - now.getDate() + 1);
    const pool =
      dashboardData.monthlyIncome > 0
        ? dashboardData.monthlyIncome - dashboardData.monthlyExpenses
        : balance;
    const dailySafe = Math.max(0, pool) / daysLeft;

    return (
      <div className="bento-nested-panel">
        <div className="bento-nested-head">
          <div>
            <h4>{t("dashboard.widgets.dailySafeToSpend")}</h4>
            <p>{t("dashboard.widgets.daysLeftThisMonth", { count: daysLeft })}</p>
          </div>
          <strong className="bento-highlight-num ll-tabular">
            {formatCurrency(dailySafe)}
            <small>{t("dates.perDay")}</small>
          </strong>
        </div>

        <p className="bento-micro-label">{t("dashboard.widgets.quickLogEveryday")}</p>
        <div className="bento-chip-row">
          {dailyQuickPresets.map((preset) => (
            <button
              key={preset.label}
              type="button"
              className={`bento-chip-btn ${activePreset === preset.label ? "active" : ""}`}
              onClick={() => openPreset(preset)}
            >
              <Plus size={13} /> {getLocalizedPresetLabel(preset.label)}
            </button>
          ))}
        </div>

        {activePreset && (
          <form className="bento-inline-form" onSubmit={handleQuickLogSubmit}>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={t("transactions.description")}
              required
            />
            <input
              type="number"
              min="1"
              step="any"
              value={quickAmount}
              onChange={(e) => setQuickAmount(e.target.value)}
              placeholder={t("transactions.amount")}
              required
            />
            <button type="submit" className="bento-accent-btn" disabled={savingQuick}>
              {savingQuick ? t("common.saving") : t("dashboard.widgets.logButton")}
            </button>
          </form>
        )}
      </div>
    );
  }

  // 2. 50 / 30 / 20 HOUSEHOLD ALLOCATION WIDGET
  if (activeWidget === "family_50_30_20") {
    return (
      <div className="bento-nested-panel">
        <div className="bento-nested-head">
          <div>
            <h4>{t("dashboard.widgets.allocationTitle")}</h4>
            <p>{t("dashboard.widgets.allocationSubtitle")}</p>
          </div>
          <div className="bento-nested-head-actions">
            <button
              type="button"
              className="bento-small-pill-btn"
              onClick={() => navigate("/splits")}
            >
              {t("nav.splits")}
            </button>
            <button
              type="button"
              className="bento-small-pill-btn"
              onClick={() => navigate("/budgets")}
            >
              {t("nav.budgets")}
            </button>
          </div>
        </div>

        <div className="bento-mini-bars">
          <div className="bento-mini-bar-row">
            <div className="bento-mini-bar-top">
              <span>{t("dashboard.widgets.essentialsLabel")}</span>
              <strong className="ll-tabular">
                {familyAllocation.essentialsPct}% · {formatCurrency(familyAllocation.essentials)}
              </strong>
            </div>
            <div className="bento-bar-track">
              <div
                className="bento-bar-fill"
                style={{
                  width: `${Math.min(100, familyAllocation.essentialsPct)}%`,
                  background: "#10d990",
                }}
              />
            </div>
          </div>

          <div className="bento-mini-bar-row">
            <div className="bento-mini-bar-top">
              <span>{t("dashboard.widgets.lifestyleLabel")}</span>
              <strong className="ll-tabular">
                {familyAllocation.lifestylePct}% · {formatCurrency(familyAllocation.lifestyle)}
              </strong>
            </div>
            <div className="bento-bar-track">
              <div
                className="bento-bar-fill"
                style={{
                  width: `${Math.min(100, familyAllocation.lifestylePct)}%`,
                  background: "#facc15",
                }}
              />
            </div>
          </div>

          <div className="bento-mini-bar-row">
            <div className="bento-mini-bar-top">
              <span>{t("dashboard.widgets.savingsLabel")}</span>
              <strong className="ll-tabular">
                {familyAllocation.savingsPct}% · {formatCurrency(familyAllocation.savings)}
              </strong>
            </div>
            <div className="bento-bar-track">
              <div
                className="bento-bar-fill"
                style={{
                  width: `${Math.min(100, familyAllocation.savingsPct)}%`,
                  background: "#9b6dff",
                }}
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 3. LIVE GROUP SPLITS & SETTLEMENT WIDGET (REAL /api/splits DATA)
  if (activeWidget === "live_splits_hub") {
    const members = splitsSummary?.members || [];
    const settlements = splitsSummary?.settlements || [];
    const sharedTotal = Number(splitsSummary?.totalSharedSpend) || 0;

    return (
      <div className="bento-nested-panel">
        <div className="bento-nested-head">
          <div>
            <h4>{t("dashboard.widgets.liveGroupSplits")}</h4>
            <p>
              {members.length === 1
                ? t("dashboard.widgets.memberSharedSingular", {
                    amount: formatCurrency(sharedTotal),
                  })
                : t("dashboard.widgets.membersShared", {
                    count: members.length,
                    amount: formatCurrency(sharedTotal),
                  })}
            </p>
          </div>
          <button
            type="button"
            className="bento-small-pill-btn"
            onClick={() => navigate("/splits")}
          >
            {t("dashboard.widgets.openSplits")} <ArrowRight size={12} />
          </button>
        </div>

        {settlements.length === 0 ? (
          <div className="bento-empty-mini">
            {members.length >= 2 ? <CheckCircle2 size={20} /> : <Users size={20} />}
            <p>
              {members.length >= 2
                ? t("dashboard.widgets.allSettledUp")
                : t("dashboard.widgets.addMembersHint")}
            </p>
          </div>
        ) : (
          <div className="bento-live-splits-mini">
            {settlements.slice(0, 3).map((s) => (
              <div
                key={`${s.fromMemberId}-${s.toMemberId}`}
                className="bento-live-split-row"
              >
                <span>
                  <strong>{s.fromName}</strong> → {s.toName}
                </span>
                <strong className="ll-tabular expense">
                  {formatCurrency(s.amount)}
                </strong>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 4. ACTIVE MONTHLY BUDGET RADAR (DEFAULT / WEALTH BUILDER)
  return (
    <div className="bento-nested-panel">
      <div className="bento-nested-head">
        <div>
          <h4>{t("dashboard.widgets.activeBudgets")}</h4>
          <p>{t("dashboard.widgets.monthlySpendingCaps")}</p>
        </div>
        <button
          type="button"
          className="bento-small-pill-btn"
          onClick={() => navigate("/budgets")}
        >
          {t("dashboard.widgets.manage")}
        </button>
      </div>

      {budgetAlerts.length === 0 ? (
        <div className="bento-empty-mini">
          <Wallet size={20} />
          <p>{t("dashboard.widgets.noBudgetsYet")}</p>
          <button
            type="button"
            className="bento-small-pill-btn"
            onClick={() => navigate("/budgets")}
          >
            {t("dashboard.widgets.createBudget")}
          </button>
        </div>
      ) : (
        <div className="bento-budget-mini-list">
          {budgetAlerts.slice(0, 3).map((b) => {
            const barColor =
              b.status === "danger"
                ? "#ff5a52"
                : b.status === "warning"
                  ? "#facc15"
                  : "#10d990";
            return (
              <div key={b.id} className="bento-budget-mini-item">
                <div className="bento-budget-mini-row">
                  <div className="bento-budget-mini-name">
                    <span
                      className="bento-mini-avatar"
                      style={{ background: `${barColor}22`, color: barColor }}
                    >
                      <Target size={14} />
                    </span>
                    <div>
                      <strong>{b.name}</strong>
                      <small className="ll-tabular">
                        {t("dashboard.widgets.spentOfLimit", {
                          spent: formatCurrency(b.spent),
                          limit: formatCurrency(b.limit),
                        })}
                      </small>
                    </div>
                  </div>
                  <span className="bento-pct-tag ll-tabular" style={{ color: barColor }}>
                    {Math.round(b.percentage)}%
                  </span>
                </div>
                <div className="bento-bar-track">
                  <div
                    className="bento-bar-fill"
                    style={{
                      width: `${Math.min(100, b.percentage)}%`,
                      background: barColor,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
