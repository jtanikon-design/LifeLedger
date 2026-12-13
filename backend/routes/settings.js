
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

