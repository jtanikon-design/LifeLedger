const express = require("express");
const authenticateToken = require("../middleware/auth");
const Transaction = require("../models/Transaction");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const {
  detectRecurringBills,
  detectBehavioralTriggers,
  simulatePurchaseAffordability,
} = require("../ml/intelligenceEngine");

const router = express.Router();
router.use(authenticateToken);

router.get("/intelligence", async (req, res) => {
  try {
    const transactions = await Transaction.find({ user_id: req.user.id })
      .sort({ date: -1, _id: -1 })
      .lean();

    const formattedTx = transactions.map((t) => ({ ...t, id: t._id.toString() }));

    const recurring = detectRecurringBills(formattedTx);
    const behavior = detectBehavioralTriggers(formattedTx);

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

router.post("/simulate-purchase", async (req, res) => {
  try {
    const { title, amount, isRecurring, category } = req.body || {};
    const numericAmount = Number(amount);

    if (
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      numericAmount > 100_000_000
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid purchase amount greater than 0.",
      });
    }

    const rawTransactions = await Transaction.find({ user_id: req.user.id }).lean();
    const transactions = rawTransactions.map((t) => ({
      ...t,
      id: t._id.toString(),
    }));

    const rawBudgets = await Budget.find({ user_id: req.user.id }).lean();
    const budgets = rawBudgets.map((b) => ({
      ...b,
      id: b._id.toString(),
      limit: b.limit_amount,
    }));

    const rawGoals = await Goal.find({ user_id: req.user.id })
      .sort({ _id: 1 })
      .lean();
    const goals = rawGoals.map((g) => ({
      ...g,
      id: g._id.toString(),
    }));

    const simulation = simulatePurchaseAffordability({
      title:
        typeof title === "string" && title.trim()
          ? title.trim().slice(0, 120)
          : "Planned purchase",
      amount: numericAmount,
      isRecurring: Boolean(isRecurring),
      category:
        typeof category === "string" ? category.trim().slice(0, 80) : "",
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
