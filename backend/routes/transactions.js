
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

// GET: Retrieve only the logged-in user's transactions
router.get("/", authenticateToken, (req, res) => {
  try {
    const transactions = db.prepare(`
      SELECT * FROM transactions
      WHERE user_id = ?
      ORDER BY date DESC, id DESC
    `).all(req.user.id);

    res.json({
      success: true,
      transactions,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// POST: Add a transaction for the logged-in user
router.post("/", authenticateToken, (req, res) => {
  try {
    const { title, amount, type, category, date } = req.body;

    if (
      !title ||
      typeof title !== "string" ||
      !title.trim() ||
      !Number.isFinite(Number(amount)) ||
      Number(amount) <= 0 ||
      !["income", "expense"].includes(type) ||
      !date
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid transaction details.",
      });
    }

    const result = db.prepare(`
      INSERT INTO transactions (
        title, amount, type, category, date, user_id
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      title.trim(),
      Number(amount),
      type,
      category || "Other",
      date,
      req.user.id
    );

    const transaction = db.prepare(`
      SELECT * FROM transactions
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

    res.status(201).json({
      success: true,
      message: "Transaction added successfully",
      transaction,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// DELETE: Delete only the logged-in user's transaction
router.delete("/:id", authenticateToken, (req, res) => {
  try {
    const result = db.prepare(`
      DELETE FROM transactions
      WHERE id = ? AND user_id = ?
    `).run(req.params.id, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found",
      });
    }

    res.json({
      success: true,
      message: "Transaction deleted successfully",
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

module.exports = router;
