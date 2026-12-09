
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

// Validate month format: YYYY-MM
function isValidMonth(month) {
  if (typeof month !== "string") return false;

  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return false;
  }

  const year = Number(month.slice(0, 4));

  return year >= 2000 && year <= 2100;
}

// Validate score details
function validateScore(data) {
  const {
    month,
    score,
    savingsScore,
    cashFlowScore,
    budgetScore,
    disciplineScore,
    monthlyIncome,
    monthlyExpenses,
    savingsRate,
  } = data;

  const validNumber = (value) =>
    typeof value === "number" && Number.isFinite(value);

  return (
    isValidMonth(month) &&
    validNumber(score) &&
    Number.isInteger(score) &&
    score >= 0 &&
    score <= 100 &&
    validNumber(savingsScore) &&
    Number.isInteger(savingsScore) &&
    savingsScore >= 0 &&
    savingsScore <= 40 &&
    validNumber(cashFlowScore) &&
    Number.isInteger(cashFlowScore) &&
    cashFlowScore >= 0 &&
    cashFlowScore <= 25 &&
    validNumber(budgetScore) &&
    budgetScore >= 0 &&
    budgetScore <= 25 &&
    validNumber(disciplineScore) &&
    Number.isInteger(disciplineScore) &&
    disciplineScore >= 0 &&
    disciplineScore <= 10 &&
    validNumber(monthlyIncome) &&
    monthlyIncome >= 0 &&
    validNumber(monthlyExpenses) &&
    monthlyExpenses >= 0 &&
    (savingsRate === null || validNumber(savingsRate))
  );
}

// GET: Retrieve this user's financial health history
router.get("/", (req, res) => {
  try {
    const history = db.prepare(`
      SELECT *
      FROM financial_health_history
      WHERE user_id = ?
      ORDER BY month DESC
    `).all(req.user.id);

    return res.json({
      success: true,
      history,
    });
  } catch (error) {
    console.error("Fetch financial health history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve financial health history.",
    });
  }
});

// POST: Save or update this user's monthly score
router.post("/", (req, res) => {
  try {
    const data = req.body || {};

    if (!validateScore(data)) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid financial health score details.",
      });
    }

    const {
      month,
      score,
      savingsScore,
      cashFlowScore,
      budgetScore,
      disciplineScore,
      monthlyIncome,
      monthlyExpenses,
      savingsRate,
    } = data;

    const result = db.prepare(`
      INSERT INTO financial_health_history (
        user_id,
        month,
        score,
        savings_score,
        cash_flow_score,
        budget_score,
        discipline_score,
        monthly_income,
        monthly_expenses,
        savings_rate
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, month)
      DO UPDATE SET
        score = excluded.score,
        savings_score = excluded.savings_score,
        cash_flow_score = excluded.cash_flow_score,
        budget_score = excluded.budget_score,
        discipline_score = excluded.discipline_score,
        monthly_income = excluded.monthly_income,
        monthly_expenses = excluded.monthly_expenses,
        savings_rate = excluded.savings_rate,
        updated_at = CURRENT_TIMESTAMP
    `).run(
      req.user.id,
      month,
      score,
      savingsScore,
      cashFlowScore,
      budgetScore,
      disciplineScore,
      monthlyIncome,
      monthlyExpenses,
      savingsRate
    );

    const record = db.prepare(`
      SELECT *
      FROM financial_health_history
      WHERE user_id = ? AND month = ?
    `).get(req.user.id, month);

    return res.status(200).json({
      success: true,
      message: "Financial health history saved successfully.",
      record,
    });
  } catch (error) {
    console.error("Save financial health history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to save financial health history.",
    });
  }
});

module.exports = router;
