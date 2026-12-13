const express = require("express");
const router = express.Router();

const FinancialHealthHistory = require("../models/FinancialHealthHistory");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

function isValidMonth(month) {
  if (typeof month !== "string") return false;
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return false;
  }
  const year = Number(month.slice(0, 4));
  return year >= 2000 && year <= 2100;
}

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

router.get("/", async (req, res) => {
  try {
    const rawHistory = await FinancialHealthHistory.find({ user_id: req.user.id })
      .sort({ month: -1 })
      .lean();

    const history = rawHistory.map((h) => ({ ...h, id: h._id.toString() }));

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

router.post("/", async (req, res) => {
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

    const updated = await FinancialHealthHistory.findOneAndUpdate(
      { user_id: req.user.id, month },
      {
        score,
        savings_score: savingsScore,
        cash_flow_score: cashFlowScore,
        budget_score: budgetScore,
        discipline_score: disciplineScore,
        monthly_income: monthlyIncome,
        monthly_expenses: monthlyExpenses,
        savings_rate: savingsRate,
        updated_at: new Date(),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    const record = updated.toJSON();
    record.id = record._id.toString();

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
