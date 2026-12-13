
const express = require("express");
const jwt = require("jsonwebtoken");
const db = require("../database");
const authenticateToken = require("../middleware/auth");
const { classifyUserProfile } = require("../ml/personaModel");

const router = express.Router();

router.use(authenticateToken);

const defaultPreferences = {
  currency: "INR",
  theme: "dark",
  lifestyle_mode: "individual",
  notifications: 1,
  budget_alerts: 1,
  goal_alerts: 1,
  weekly_report: 0,
  curated_profile: null,
  survey_completed: 0,
};

const allowedLifestyleModes = [
  "individual",
  "student",
  "family",
  "bachelorette",
];

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CURRENCY_RATES_FROM_USD = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
};

function convertUserMonetaryData(userId, fromCurrency, toCurrency) {
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) {
    return false;
  }
  const fromRate = CURRENCY_RATES_FROM_USD[fromCurrency];
  const toRate = CURRENCY_RATES_FROM_USD[toCurrency];
  if (!fromRate || !toRate) return false;

  const factor = toRate / fromRate;

  const runConversion = db.transaction(() => {
    db.prepare(
      `UPDATE transactions
       SET amount = ROUND(amount * ?, 2)
       WHERE user_id = ?`
    ).run(factor, userId);

    db.prepare(
      `UPDATE budgets
       SET limit_amount = ROUND(limit_amount * ?, 2),
           spent = ROUND(spent * ?, 2)
       WHERE user_id = ?`
    ).run(factor, factor, userId);

    db.prepare(
      `UPDATE goals
       SET target = ROUND(target * ?, 2),
           saved = ROUND(saved * ?, 2)
       WHERE user_id = ?`
    ).run(factor, factor, userId);

    db.prepare(
      `UPDATE group_expenses
       SET amount = ROUND(amount * ?, 2)
       WHERE user_id = ?`
    ).run(factor, userId);

    const expensesWithShares = db
      .prepare(
        `SELECT id, split_shares FROM group_expenses
         WHERE user_id = ? AND split_shares IS NOT NULL AND split_shares != ''`
      )
      .all(userId);
    const updateShareStmt = db.prepare(
      `UPDATE group_expenses SET split_shares = ? WHERE id = ? AND user_id = ?`
    );
    for (const row of expensesWithShares) {
      try {
        const parsed = JSON.parse(row.split_shares);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const scaled = {};
          for (const [memberId, val] of Object.entries(parsed)) {
            const num = Number(val);
            if (Number.isFinite(num) && num >= 0) {
              scaled[memberId] = Math.round(num * factor * 100) / 100;
            }
          }
          updateShareStmt.run(JSON.stringify(scaled), row.id, userId);
        }
      } catch {
        // ignore malformed split_shares
      }
    }

    db.prepare(
      `UPDATE financial_health_history
       SET monthly_income = ROUND(monthly_income * ?, 2),
           monthly_expenses = ROUND(monthly_expenses * ?, 2)
       WHERE user_id = ?`
    ).run(factor, factor, userId);
  });

  runConversion();
  return true;
}

function formatPreferences(preferences) {
  const mode = allowedLifestyleModes.includes(preferences.lifestyle_mode)
    ? preferences.lifestyle_mode
    : "individual";

  let curatedProfile = null;
  if (typeof preferences.curated_profile === "string" && preferences.curated_profile.trim()) {
    try {
      curatedProfile = JSON.parse(preferences.curated_profile);
    } catch {
      curatedProfile = null;
    }
  } else if (preferences.curated_profile && typeof preferences.curated_profile === "object") {
    curatedProfile = preferences.curated_profile;
  }

  return {
    ...preferences,
    lifestyle_mode: mode,
    notifications: Boolean(preferences.notifications),
    budget_alerts: Boolean(preferences.budget_alerts),
    goal_alerts: Boolean(preferences.goal_alerts),
    weekly_report: Boolean(preferences.weekly_report),
    curated_profile: curatedProfile,
    survey_completed: Boolean(preferences.survey_completed),
  };
}

function toDatabaseBoolean(value) {
  if (value === true || value === 1) return 1;
  if (value === false || value === 0) return 0;
  return null;
}

// GET PROFILE
router.get("/profile", (req, res) => {
  try {
    const profile = db.prepare(`
      SELECT name, email
      FROM profiles
      WHERE user_id = ?
    `).get(req.user.id);

    if (profile) {
      return res.json({
        success: true,
        profile,
      });
    }

    const user = db.prepare(`
      SELECT name, email
      FROM users
      WHERE id = ?
    `).get(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    return res.json({
      success: true,
      profile: user,
    });
  } catch (error) {
    console.error("Fetch profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve profile.",
    });
  }
});

// UPDATE PROFILE
router.put("/profile", (req, res) => {
  try {
    const { name, email } = req.body || {};

    if (
      typeof name !== "string" ||
      typeof email !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required.",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      !cleanName ||
      cleanName.length > 100 ||
      cleanEmail.length > 254 ||
      !emailRegex.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid name and email.",
      });
    }

    const updateProfile = db.transaction(() => {
      const result = db.prepare(`
        UPDATE users
        SET name = ?, email = ?
        WHERE id = ?
      `).run(cleanName, cleanEmail, req.user.id);

      if (result.changes === 0) {
        return null;
      }

      db.prepare(`
        INSERT INTO profiles (name, email, user_id)
        VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          name = excluded.name,
          email = excluded.email
      `).run(cleanName, cleanEmail, req.user.id);

      return db.prepare(`
        SELECT name, email
        FROM profiles
        WHERE user_id = ?
      `).get(req.user.id);
    });

    const profile = updateProfile();

    if (!profile) {
      return res.status(404).json({
        success: false,
        message: "User account not found.",
      });
    }

    const refreshedToken = jwt.sign(
      { id: req.user.id, email: profile.email },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    return res.json({
      success: true,
      message: "Profile updated successfully",
      profile,
      token: refreshedToken,
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({
        success: false,
        message: "This email is already in use.",
      });
    }

    console.error("Update profile error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update profile.",
    });
  }
});

// GET PREFERENCES
router.get("/preferences", (req, res) => {
  try {
    const preferences = db.prepare(`
      SELECT * FROM preferences
      WHERE user_id = ?
    `).get(req.user.id);

    return res.json({
      success: true,
      preferences: formatPreferences(
        preferences || defaultPreferences
      ),
    });
  } catch (error) {
    console.error("Fetch preferences error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve preferences.",
    });
  }
});

// UPDATE PREFERENCES
router.put("/preferences", (req, res) => {
  try {
    const {
      currency = "INR",
      theme = "dark",
      lifestyleMode = "individual",
      notifications = true,
      budgetAlerts = true,
      goalAlerts = true,
      weeklyReport = false,
    } = req.body || {};

    const allowedCurrencies = ["INR", "USD", "EUR", "GBP"];
    const allowedThemes = ["dark", "light"];

    const notificationValue = toDatabaseBoolean(notifications);
    const budgetValue = toDatabaseBoolean(budgetAlerts);
    const goalValue = toDatabaseBoolean(goalAlerts);
    const weeklyValue = toDatabaseBoolean(weeklyReport);

    if (
      typeof currency !== "string" ||
      !allowedCurrencies.includes(currency) ||
      typeof theme !== "string" ||
      !allowedThemes.includes(theme) ||
      typeof lifestyleMode !== "string" ||
      !allowedLifestyleModes.includes(lifestyleMode) ||
      notificationValue === null ||
      budgetValue === null ||
      goalValue === null ||
      weeklyValue === null
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid preference settings.",
      });
    }

    const existingPref = db
      .prepare("SELECT currency FROM preferences WHERE user_id = ?")
      .get(req.user.id);
    const previousCurrency = existingPref?.currency || null;

    const currencyConverted = convertUserMonetaryData(
      req.user.id,
      previousCurrency,
      currency
    );

    db.prepare(`
      INSERT INTO preferences (
        currency,
        theme,
        lifestyle_mode,
        notifications,
        budget_alerts,
        goal_alerts,
        weekly_report,
        user_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        currency = excluded.currency,
        theme = excluded.theme,
        lifestyle_mode = excluded.lifestyle_mode,
        notifications = excluded.notifications,
        budget_alerts = excluded.budget_alerts,
        goal_alerts = excluded.goal_alerts,
        weekly_report = excluded.weekly_report
    `).run(
      currency,
      theme,
      lifestyleMode,
      notificationValue,
      budgetValue,
      goalValue,
      weeklyValue,
      req.user.id
    );

    const preferences = db.prepare(`
      SELECT * FROM preferences
      WHERE user_id = ?
    `).get(req.user.id);

    return res.json({
      success: true,
      message: "Preferences updated successfully",
      currencyConverted,
      preferences: formatPreferences(preferences),
    });
  } catch (error) {
    console.error("Update preferences error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update preferences.",
    });
  }
});

// POST /api/settings/survey
// Runs the 12-feature ML classifier on survey answers + observed ledger behavior
// and saves the curated workspace profile.
router.post("/survey", (req, res) => {
  try {
    const { answers = {}, currency, skip = false } = req.body || {};
    const allowedCurrencies = ["INR", "USD", "EUR", "GBP"];

    const existing = db
      .prepare("SELECT * FROM preferences WHERE user_id = ?")
      .get(req.user.id);

    const safeCurrency =
      typeof currency === "string" && allowedCurrencies.includes(currency)
        ? currency
        : existing?.currency || "USD";

    if (skip) {
      db.prepare(`
        INSERT INTO preferences (
          currency, theme, lifestyle_mode, notifications, budget_alerts, goal_alerts, weekly_report, survey_completed, user_id
        )
        VALUES (?, 'dark', ?, 1, 1, 1, 0, 1, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          survey_completed = 1
      `).run(safeCurrency, existing?.lifestyle_mode || "individual", req.user.id);

      const updated = db
        .prepare("SELECT * FROM preferences WHERE user_id = ?")
        .get(req.user.id);

      return res.json({
        success: true,
        preferences: formatPreferences(updated),
      });
    }

    // Gather observed behavioral signals from user's own SQLite records
    const txStats = db
      .prepare(
        `SELECT COUNT(*) AS txCount, AVG(CASE WHEN type = 'expense' THEN amount END) AS avgExpense
         FROM transactions
         WHERE user_id = ?`
      )
      .get(req.user.id);

    const splitStats = db
      .prepare(
        `SELECT COUNT(*) AS splitExpenseCount
         FROM group_expenses
         WHERE user_id = ? AND is_settlement = 0`
      )
      .get(req.user.id);

    const curated = classifyUserProfile(answers, {
      txCount: txStats?.txCount || 0,
      avgExpense: txStats?.avgExpense || 0,
      splitExpenseCount: splitStats?.splitExpenseCount || 0,
    });

    const currencyConverted = convertUserMonetaryData(
      req.user.id,
      existing?.currency || null,
      safeCurrency
    );

    db.prepare(`
      INSERT INTO preferences (
        currency,
        theme,
        lifestyle_mode,
        notifications,
        budget_alerts,
        goal_alerts,
        weekly_report,
        curated_profile,
        survey_completed,
        user_id
      )
      VALUES (?, 'dark', ?, 1, 1, 1, 0, ?, 1, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        currency = excluded.currency,
        theme = 'dark',
        lifestyle_mode = excluded.lifestyle_mode,
        curated_profile = excluded.curated_profile,
        survey_completed = 1
    `).run(
      safeCurrency,
      curated.lifestyleMode,
      JSON.stringify(curated),
      req.user.id
    );

    const updated = db
      .prepare("SELECT * FROM preferences WHERE user_id = ?")
      .get(req.user.id);

    return res.json({
      success: true,
      currencyConverted,
      curatedProfile: curated,
      preferences: formatPreferences(updated),
    });
  } catch (error) {
    console.error("ML survey analysis error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to analyze financial profile.",
    });
  }
});

module.exports = router;

