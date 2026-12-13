const express = require("express");
const db = require("../database");
const authenticateToken = require("../middleware/auth");
const {
  detectRecurringBills,
  detectBehavioralTriggers,
  simulatePurchaseAffordability,
} = require("../ml/intelligenceEngine");

const router = express.Router();
router.use(authenticateToken);

// GET /api/insights/intelligence
// Runs unsupervised recurring bill detection + behavioral spending trigger analysis
router.get("/intelligence", (req, res) => {
  try {
    const transactions = db
      .prepare(
        `SELECT id, title, amount, type, category, date
         FROM transactions
         WHERE user_id = ?
         ORDER BY date DESC, id DESC`
      )
      .all(req.user.id);

    const recurring = detectRecurringBills(transactions);
    const behavior = detectBehavioralTriggers(transactions);

    return res.json({
      success: true,
      recurring,
      behavior,
    });
  } catch (error) {
    console.error("Intelligence insights error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to compute financial intelligence insights.",
    });
  }
});

// POST /api/insights/simulate-purchase
// Runs 1,000-trial Monte Carlo affordability & goal-delay simulation
router.post("/simulate-purchase", (req, res) => {
  try {
    const { title, amount, isRecurring, category } = req.body || {};
    const numericAmount = Number(amount);

    if (!Number.isFinite(numericAmount) || numericAmount <= 0 || numericAmount > 100_000_000) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid purchase amount greater than 0.",
      });
    }

    const transactions = db
      .prepare(
        `SELECT id, title, amount, type, category, date
         FROM transactions
         WHERE user_id = ?`
      )
      .all(req.user.id);

    const budgets = db
      .prepare(
        `SELECT id, name, category, limit_amount AS "limit"
         FROM budgets
         WHERE user_id = ?`
      )
      .all(req.user.id);

    const goals = db
      .prepare(
        `SELECT id, name, target, saved, deadline
         FROM goals
         WHERE user_id = ?
         ORDER BY id ASC`
      )
      .all(req.user.id);

    const simulation = simulatePurchaseAffordability({
      title: typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : "Planned purchase",
      amount: numericAmount,
      isRecurring: Boolean(isRecurring),
      category: typeof category === "string" ? category.trim().slice(0, 80) : "",
      transactions,
      budgets,
      goals,
    });

    return res.json({
      success: true,
      simulation,
    });
  } catch (error) {
    console.error("Purchase simulation error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to simulate purchase affordability right now.",
    });
  }
});

module.exports = router;
