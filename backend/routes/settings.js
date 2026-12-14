const express = require("express");
const jwt = require("jsonwebtoken");
const authenticateToken = require("../middleware/auth");
const { classifyUserProfile } = require("../ml/personaModel");

const User = require("../models/User");
const Profile = require("../models/Profile");
const Preferences = require("../models/Preferences");
const Transaction = require("../models/Transaction");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const GroupExpense = require("../models/GroupExpense");
const FinancialHealthHistory = require("../models/FinancialHealthHistory");

const router = express.Router();
router.use(authenticateToken);

const defaultPreferences = {
  currency: "USD",
  theme: "dark",
  lifestyle_mode: "individual",
  notifications: true,
  budget_alerts: true,
  goal_alerts: true,
  weekly_report: false,
  curated_profile: null,
  survey_completed: false,
  language: "en-IN",
};

const allowedLifestyleModes = ["individual", "student", "family", "bachelorette"];
const allowedCurrencies = ["INR", "USD", "EUR", "GBP"];
const allowedThemes = ["dark", "light"];
const allowedLanguages = ["en-IN", "te-IN", "hi-IN"];
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const CURRENCY_RATES_FROM_USD = {
  USD: 1,
  INR: 84.5,
  EUR: 0.92,
  GBP: 0.79,
};

async function convertUserMonetaryData(userId, fromCurrency, toCurrency) {
  if (!fromCurrency || !toCurrency || fromCurrency === toCurrency) {
    return false;
  }
  const fromRate = CURRENCY_RATES_FROM_USD[fromCurrency];
  const toRate = CURRENCY_RATES_FROM_USD[toCurrency];
  if (!fromRate || !toRate) return false;

  const factor = toRate / fromRate;

  const transactions = await Transaction.find({ user_id: userId });
  for (const t of transactions) {
    t.amount = Math.round(t.amount * factor * 100) / 100;
    await t.save();
  }

  const budgets = await Budget.find({ user_id: userId });
  for (const b of budgets) {
    b.limit_amount = Math.round(b.limit_amount * factor * 100) / 100;
    b.spent = Math.round(b.spent * factor * 100) / 100;
    await b.save();
  }

  const goals = await Goal.find({ user_id: userId });
  for (const g of goals) {
    g.target = Math.round(g.target * factor * 100) / 100;
    g.saved = Math.round(g.saved * factor * 100) / 100;
    await g.save();
  }

  const groupExpenses = await GroupExpense.find({ user_id: userId });
  for (const ge of groupExpenses) {
    ge.amount = Math.round(ge.amount * factor * 100) / 100;
    if (
      ge.split_shares &&
      typeof ge.split_shares === "object" &&
      !Array.isArray(ge.split_shares)
    ) {
      const scaled = {};
      for (const [memberId, val] of Object.entries(ge.split_shares)) {
        const num = Number(val);
        if (Number.isFinite(num) && num >= 0) {
          scaled[memberId] = Math.round(num * factor * 100) / 100;
        }
      }
      ge.split_shares = scaled;
    }
    await ge.save();
  }

  const healthHistories = await FinancialHealthHistory.find({ user_id: userId });
  for (const hh of healthHistories) {
    hh.monthly_income = Math.round(hh.monthly_income * factor * 100) / 100;
    hh.monthly_expenses = Math.round(hh.monthly_expenses * factor * 100) / 100;
    await hh.save();
  }

  return true;
}

function formatPreferences(preferences) {
  const mode = allowedLifestyleModes.includes(preferences.lifestyle_mode)
    ? preferences.lifestyle_mode
    : "individual";

  let curatedProfile = null;
  if (
    typeof preferences.curated_profile === "string" &&
    preferences.curated_profile.trim()
  ) {
    try {
      curatedProfile = JSON.parse(preferences.curated_profile);
    } catch {
      curatedProfile = null;
    }
  } else if (
    preferences.curated_profile &&
    typeof preferences.curated_profile === "object"
  ) {
    curatedProfile = preferences.curated_profile;
  }

  return {
    ...preferences,
    lifestyle_mode: mode,
    lifestyleMode: mode,
    notifications: Boolean(preferences.notifications),
    budget_alerts: Boolean(preferences.budget_alerts),
    goal_alerts: Boolean(preferences.goal_alerts),
    weekly_report: Boolean(preferences.weekly_report),
    curated_profile: curatedProfile,
    curatedProfile: curatedProfile,
    survey_completed: Boolean(preferences.survey_completed),
    language: allowedLanguages.includes(preferences.language)
      ? preferences.language
      : "en-IN",
  };
}

router.get("/profile", async (req, res) => {
  try {
    const profile = await Profile.findOne({ user_id: req.user.id })
      .select("name email -_id")
      .lean();
    if (profile) {
      return res.json({ success: true, profile });
    }
    const user = await User.findById(req.user.id)
      .select("name email -_id")
      .lean();
    if (!user) {
      return res
        .status(404)
        .json({ success: false, message: "User account not found." });
    }
    return res.json({ success: true, profile: user });
  } catch (error) {
    console.error("Fetch profile error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to retrieve profile." });
  }
});

router.put("/profile", async (req, res) => {
  try {
    const { name, email } = req.body || {};
    if (typeof name !== "string" || typeof email !== "string") {
      return res
        .status(400)
        .json({ success: false, message: "Name and email are required." });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      !cleanName ||
      cleanName.length > 100 ||
      cleanEmail.length > 254 ||
      !emailRegex.test(cleanEmail)
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Please enter a valid name and email." });
    }

    const existingEmailUser = await User.findOne({
      email: cleanEmail,
      _id: { $ne: req.user.id },
    }).lean();
    if (existingEmailUser) {
      return res
        .status(409)
        .json({ success: false, message: "This email is already in use." });
    }

    const updatedUser = await User.findByIdAndUpdate(
      req.user.id,
      { name: cleanName, email: cleanEmail },
      { new: true }
    );

    if (!updatedUser) {
      return res
        .status(404)
        .json({ success: false, message: "User account not found." });
    }

    await Profile.findOneAndUpdate(
      { user_id: req.user.id },
      { name: cleanName, email: cleanEmail },
      { upsert: true, new: true }
    );

    const profile = { name: cleanName, email: cleanEmail };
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
    console.error("Update profile error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to update profile." });
  }
});

router.get("/preferences", async (req, res) => {
  try {
    let pref = await Preferences.findOne({ user_id: req.user.id }).lean();
    if (!pref) {
      pref = defaultPreferences;
    }
    return res.json({
      success: true,
      preferences: formatPreferences(pref),
    });
  } catch (error) {
    console.error("Fetch preferences error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to retrieve preferences." });
  }
});

router.put("/preferences", async (req, res) => {
  try {
    const body = req.body || {};
    const {
      currency = "USD",
      theme = "dark",
      lifestyleMode = "individual",
      notifications = true,
      budgetAlerts = true,
      goalAlerts = true,
      weeklyReport = false,
      language,
    } = body;

    const hasLanguageInput =
      Object.prototype.hasOwnProperty.call(body, "language") &&
      language !== undefined;

    if (
      typeof currency !== "string" ||
      !allowedCurrencies.includes(currency) ||
      typeof theme !== "string" ||
      !allowedThemes.includes(theme) ||
      typeof lifestyleMode !== "string" ||
      !allowedLifestyleModes.includes(lifestyleMode) ||
      (hasLanguageInput &&
        (typeof language !== "string" || !allowedLanguages.includes(language))) ||
      typeof notifications !== "boolean" ||
      typeof budgetAlerts !== "boolean" ||
      typeof goalAlerts !== "boolean" ||
      typeof weeklyReport !== "boolean"
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid preference settings." });
    }

    const existingPref = await Preferences.findOne({ user_id: req.user.id }).lean();
    const previousCurrency = existingPref?.currency || null;
    const resolvedLanguage = hasLanguageInput
      ? language
      : allowedLanguages.includes(existingPref?.language)
        ? existingPref.language
        : "en-IN";

    const currencyConverted = await convertUserMonetaryData(
      req.user.id,
      previousCurrency,
      currency
    );

    const updatedPref = await Preferences.findOneAndUpdate(
      { user_id: req.user.id },
      {
        currency,
        theme,
        lifestyle_mode: lifestyleMode,
        notifications,
        budget_alerts: budgetAlerts,
        goal_alerts: goalAlerts,
        weekly_report: weeklyReport,
        language: resolvedLanguage,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.json({
      success: true,
      message: "Preferences updated successfully",
      currencyConverted,
      preferences: formatPreferences(updatedPref),
    });
  } catch (error) {
    console.error("Update preferences error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to update preferences." });
  }
});

router.post("/survey", async (req, res) => {
  try {
    const body = req.body || {};
    const { answers = {}, currency, language, skip = false } = body;

    const hasLanguageInput =
      Object.prototype.hasOwnProperty.call(body, "language") &&
      language !== undefined;

    if (
      hasLanguageInput &&
      (typeof language !== "string" || !allowedLanguages.includes(language))
    ) {
      return res
        .status(400)
        .json({ success: false, message: "Invalid language preference." });
    }

    const existing = await Preferences.findOne({ user_id: req.user.id }).lean();
    const safeCurrency =
      typeof currency === "string" && allowedCurrencies.includes(currency)
        ? currency
        : existing?.currency || "USD";
    const safeLanguage = hasLanguageInput
      ? language
      : allowedLanguages.includes(existing?.language)
        ? existing.language
        : "en-IN";

    if (skip) {
      const updated = await Preferences.findOneAndUpdate(
        { user_id: req.user.id },
        {
          currency: safeCurrency,
          theme: "dark",
          lifestyle_mode: existing?.lifestyle_mode || "individual",
          notifications:
            existing?.notifications !== undefined ? Boolean(existing.notifications) : true,
          budget_alerts:
            existing?.budget_alerts !== undefined ? Boolean(existing.budget_alerts) : true,
          goal_alerts:
            existing?.goal_alerts !== undefined ? Boolean(existing.goal_alerts) : true,
          weekly_report:
            existing?.weekly_report !== undefined ? Boolean(existing.weekly_report) : false,
          language: safeLanguage,
          survey_completed: true,
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();

      return res.json({
        success: true,
        preferences: formatPreferences(updated),
      });
    }

    const userTransactions = await Transaction.find({ user_id: req.user.id }).lean();
    const txCount = userTransactions.length;
    const expenseTx = userTransactions.filter((t) => t.type === "expense");
    const avgExpense =
      expenseTx.length > 0
        ? expenseTx.reduce((sum, t) => sum + t.amount, 0) / expenseTx.length
        : 0;

    const groupExpenseCount = await GroupExpense.countDocuments({
      user_id: req.user.id,
      is_settlement: false,
    });

    const curated = classifyUserProfile(answers, {
      txCount,
      avgExpense,
      splitExpenseCount: groupExpenseCount,
    });

    const currencyConverted = await convertUserMonetaryData(
      req.user.id,
      existing?.currency || null,
      safeCurrency
    );

    const updated = await Preferences.findOneAndUpdate(
      { user_id: req.user.id },
      {
        currency: safeCurrency,
        theme: "dark",
        lifestyle_mode: curated.lifestyleMode,
        curated_profile: curated,
        language: safeLanguage,
        survey_completed: true,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();

    return res.json({
      success: true,
      currencyConverted,
      curatedProfile: curated,
      preferences: formatPreferences(updated),
    });
  } catch (error) {
    console.error("ML survey analysis error:", error);
    return res
      .status(500)
      .json({ success: false, message: "Unable to analyze financial profile." });
  }
});

module.exports = router;
