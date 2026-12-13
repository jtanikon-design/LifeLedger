const express = require("express");
const router = express.Router();

const Budget = require("../models/Budget");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

async function getBudgetId(req, res) {
  const id = req.params.id;
  if (!id || id.length !== 24) {
    res.status(400).json({
      success: false,
      message: "Invalid budget ID.",
    });
    return null;
  }
  return id;
}

function validateBudget(data, requireSpent = false) {
  const { name, category, limit, spent } = data;
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 100 ||
    (category !== undefined &&
      (typeof category !== "string" || category.trim().length > 100)) ||
    typeof limit !== "number" ||
    !Number.isFinite(limit) ||
    limit <= 0 ||
    (requireSpent && typeof spent !== "number") ||
    (spent !== undefined &&
      (typeof spent !== "number" ||
        !Number.isFinite(spent) ||
        spent < 0))
  ) {
    return false;
  }
  return true;
}

router.get("/", async (req, res) => {
  try {
    const rawBudgets = await Budget.find({ user_id: req.user.id }).sort({ _id: -1 }).lean();
    const budgets = rawBudgets.map((b) => ({ ...b, id: b._id.toString() }));

    return res.json({
      success: true,
      budgets,
    });
  } catch (error) {
    console.error("Fetch budgets error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to retrieve budgets.",
    });
  }
});

router.post("/", async (req, res) => {
  try {
    const { name, category, limit, spent } = req.body || {};

    if (!validateBudget(req.body || {})) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid budget details.",
      });
    }

    const created = await Budget.create({
      name: name.trim(),
      category: category?.trim() || "Other",
      limit_amount: limit,
      spent: spent ?? 0,
      user_id: req.user.id,
    });

    const budget = created.toJSON();
    budget.id = budget._id.toString();

    return res.status(201).json({
      success: true,
      message: "Budget added successfully",
      budget,
    });
  } catch (error) {
    console.error("Create budget error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create budget.",
    });
  }
});

router.put("/:id", async (req, res) => {
  try {
    const id = await getBudgetId(req, res);
    if (id === null) return;

    const { name, category, limit, spent } = req.body || {};

    if (!validateBudget(req.body || {}, true)) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid budget details.",
      });
    }

    const updated = await Budget.findOneAndUpdate(
      { _id: id, user_id: req.user.id },
      {
        name: name.trim(),
        category: category?.trim() || "Other",
        limit_amount: limit,
        spent: spent,
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Budget not found.",
      });
    }

    const budget = updated.toJSON();
    budget.id = budget._id.toString();

    return res.json({
      success: true,
      message: "Budget updated successfully",
      budget,
    });
  } catch (error) {
    console.error("Update budget error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to update budget.",
    });
  }
});

router.delete("/:id", async (req, res) => {
  try {
    const id = await getBudgetId(req, res);
    if (id === null) return;

    const deleted = await Budget.findOneAndDelete({ _id: id, user_id: req.user.id });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Budget not found.",
      });
    }

    return res.json({
      success: true,
      message: "Budget deleted successfully",
    });
  } catch (error) {
    console.error("Delete budget error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete budget.",
    });
  }
});

module.exports = router;
