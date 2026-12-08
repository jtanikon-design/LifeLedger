
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

// GET: Retrieve only this user's budgets
router.get("/", authenticateToken, (req, res) => {
  try {
    const budgets = db.prepare(`
      SELECT * FROM budgets
      WHERE user_id = ?
      ORDER BY id DESC
    `).all(req.user.id);

    res.json({
      success: true,
      budgets,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// POST: Add a new budget
router.post("/", authenticateToken, (req, res) => {
  try {
    const { name, category, limit, spent } = req.body;

    if (
      !name ||
      !String(name).trim() ||
      !Number.isFinite(Number(limit)) ||
      Number(limit) <= 0 ||
      (spent !== undefined &&
        (!Number.isFinite(Number(spent)) || Number(spent) < 0))
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid budget details.",
      });
    }

    const result = db.prepare(`
      INSERT INTO budgets (name, category, limit_amount, spent, user_id)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      String(name).trim(),
      category || "Other",
      Number(limit),
      Number(spent || 0),
      req.user.id
    );

    const budget = db.prepare(`
      SELECT * FROM budgets
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

    res.status(201).json({
      success: true,
      message: "Budget added successfully",
      budget,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// PUT: Update only this user's budget
router.put("/:id", authenticateToken, (req, res) => {
  try {
    const { name, category, limit, spent } = req.body;

    if (
      !name ||
      !String(name).trim() ||
      !Number.isFinite(Number(limit)) ||
      Number(limit) <= 0 ||
      !Number.isFinite(Number(spent)) ||
      Number(spent) < 0
    ) {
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
      String(name).trim(),
      category || "Other",
      Number(limit),
      Number(spent),
      req.params.id,
      req.user.id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Budget not found",
      });
    }

    const budget = db.prepare(`
      SELECT * FROM budgets
      WHERE id = ? AND user_id = ?
    `).get(req.params.id, req.user.id);

    res.json({
      success: true,
      message: "Budget updated successfully",
      budget,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// DELETE: Remove only this user's budget
router.delete("/:id", authenticateToken, (req, res) => {
  try {
    const result = db.prepare(`
      DELETE FROM budgets
      WHERE id = ? AND user_id = ?
    `).run(req.params.id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Budget not found",
      });
    }

    res.json({
      success: true,
      message: "Budget deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
