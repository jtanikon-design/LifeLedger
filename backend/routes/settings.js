
const express = require("express");
const db = require("../database");

const router = express.Router();

// Default profile
const defaultProfile = {
  name: "LifeLedger User",
  email: "user@lifeledger.com",
};

// Default preferences
const defaultPreferences = {
  currency: "INR",
  theme: "dark",
  notifications: 1,
  budget_alerts: 1,
  goal_alerts: 1,
  weekly_report: 0,
};

// Convert database integer values into booleans
function formatPreferences(preferences) {
  return {
    ...preferences,
    notifications: Boolean(preferences.notifications),
    budget_alerts: Boolean(preferences.budget_alerts),
    goal_alerts: Boolean(preferences.goal_alerts),
    weekly_report: Boolean(preferences.weekly_report),
  };
}

// GET PROFILE
router.get("/profile", (req, res) => {
  try {
    const profile = db.prepare(
      "SELECT * FROM profiles WHERE id = 1"
    ).get();

    res.json({
      success: true,
      profile: profile || defaultProfile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// UPDATE PROFILE
router.put("/profile", (req, res) => {
  try {
    const { name, email } = req.body;

    if (!name || !email) {
      return res.status(400).json({
        success: false,
        message: "Name and email are required",
      });
    }

    const cleanName = String(name).trim();
    const cleanEmail = String(email).trim();

    if (!cleanName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid name and email",
      });
    }

    db.prepare(`
      INSERT INTO profiles (id, name, email)
      VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        email = excluded.email
    `).run(cleanName, cleanEmail);

    const profile = db.prepare(
      "SELECT * FROM profiles WHERE id = 1"
    ).get();

    res.json({
      success: true,
      message: "Profile updated successfully",
      profile,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// GET PREFERENCES
router.get("/preferences", (req, res) => {
  try {
    const preferences = db.prepare(
      "SELECT * FROM preferences WHERE id = 1"
    ).get();

    res.json({
      success: true,
      preferences: formatPreferences(
        preferences || defaultPreferences
      ),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// UPDATE PREFERENCES
router.put("/preferences", (req, res) => {
  try {
    const {
      currency = "INR",
      theme = "dark",
      notifications = true,
      budgetAlerts = true,
      goalAlerts = true,
      weeklyReport = false,
    } = req.body;

    const allowedCurrencies = ["INR", "USD", "EUR", "GBP"];
    const allowedThemes = ["dark", "light"];

    if (!allowedCurrencies.includes(currency)) {
      return res.status(400).json({
        success: false,
        message: "Invalid currency",
      });
    }

    if (!allowedThemes.includes(theme)) {
      return res.status(400).json({
        success: false,
        message: "Invalid theme",
      });
    }

    const toDatabaseBoolean = (value) =>
      value === true || value === 1 || value === "true" ? 1 : 0;

    db.prepare(`
      INSERT INTO preferences (
        id,
        currency,
        theme,
        notifications,
        budget_alerts,
        goal_alerts,
        weekly_report
      )
      VALUES (1, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        currency = excluded.currency,
        theme = excluded.theme,
        notifications = excluded.notifications,
        budget_alerts = excluded.budget_alerts,
        goal_alerts = excluded.goal_alerts,
        weekly_report = excluded.weekly_report
    `).run(
      currency,
      theme,
      toDatabaseBoolean(notifications),
      toDatabaseBoolean(budgetAlerts),
      toDatabaseBoolean(goalAlerts),
      toDatabaseBoolean(weeklyReport)
    );

    const preferences = db.prepare(
      "SELECT * FROM preferences WHERE id = 1"
    ).get();

    res.json({
      success: true,
      message: "Preferences updated successfully",
      preferences: formatPreferences(preferences),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
