
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

// Validate budget ID
function getBudgetId(req, res) {
  const id = Number(req.params.id);

  if (!Number.isSafeInteger(id) || id <= 0) {
    res.status(400).json({
      success: false,
      message: "Invalid budget ID.",
    });
    return null;
  }

  return id;
}

// Validate budget input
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

// GET: Retrieve only this user's budgets
router.get("/", (req, res) => {
  try {
    const budgets = db.prepare(`
      SELECT * FROM budgets
      WHERE user_id = ?
      ORDER BY id DESC
    `).all(req.user.id);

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

// POST: Add a new budget
router.post("/", (req, res) => {
  try {
    const { name, category, limit, spent } = req.body || {};

    if (!validateBudget(req.body || {})) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid budget details.",
      });
    }

    const result = db.prepare(`
      INSERT INTO budgets (name, category, limit_amount, spent, user_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      name.trim(),
      category?.trim() || "Other",
      limit,
      spent ?? 0,
      req.user.id
    );

    const budget = db.prepare(`
      SELECT * FROM budgets
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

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

// PUT: Update only this user's budget
router.put("/:id", (req, res) => {
  try {
    const id = getBudgetId(req, res);
    if (id === null) return;

    const { name, category, limit, spent } = req.body || {};

    if (!validateBudget(req.body || {}, true)) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid budget details.",
      });
    }

    const result = db.prepare(`
      UPDATE budgets
      SET name = ?, category = ?, limit_amount = ?, spent = ?
      WHERE id = ? AND user_id = ?
    `).run(
      name.trim(),
      category?.trim() || "Other",
      limit,
      spent,
      id,
      req.user.id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Budget not found.",
      });
    }

    const budget = db.prepare(`
      SELECT * FROM budgets
      WHERE id = ? AND user_id = ?
    `).get(id, req.user.id);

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

// DELETE: Remove only this user's budget
router.delete("/:id", (req, res) => {
  try {
    const id = getBudgetId(req, res);
    if (id === null) return;

    const result = db.prepare(`
      DELETE FROM budgets
      WHERE id = ? AND user_id = ?
    `).run(id, req.user.id);

    if (result.changes === 0) {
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
