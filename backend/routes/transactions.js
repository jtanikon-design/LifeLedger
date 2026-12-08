
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

// GET: Retrieve only the logged-in user's transactions
router.get("/", (req, res) => {
  try {
    const transactions = db.prepare(`
      SELECT * FROM transactions
      WHERE user_id = ?
      ORDER BY date DESC, id DESC
    `).all(req.user.id);

    return res.json({
      success: true,
      transactions,
    });
  } catch (error) {
    console.error("Fetch transactions error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve transactions.",
    });
  }
});

// POST: Add a transaction for the logged-in user
router.post("/", (req, res) => {
  try {
    const { title, amount, type, category, date } = req.body || {};

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 150 ||
      typeof amount !== "number" ||
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !["income", "expense"].includes(type) ||
      (category !== undefined &&
        (typeof category !== "string" || category.trim().length > 100)) ||
      typeof date !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date + "T00:00:00Z")) ||
      new Date(date + "T00:00:00Z").toISOString().slice(0, 10) !== date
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
      amount,
      type,
      category?.trim() || "Other",
      date,
      req.user.id
    );

    const transaction = db.prepare(`
      SELECT * FROM transactions
      WHERE id = ? AND user_id = ?
    `).get(result.lastInsertRowid, req.user.id);

    return res.status(201).json({
      success: true,
      message: "Transaction added successfully",
      transaction,
    });
  } catch (error) {
    console.error("Create transaction error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create transaction.",
    });
  }
});

// DELETE: Delete only the logged-in user's transaction
router.delete("/:id", (req, res) => {
  try {
    const transactionId = Number(req.params.id);

    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID.",
      });
    }

    const result = db.prepare(`
      DELETE FROM transactions
      WHERE id = ? AND user_id = ?
    `).run(transactionId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found.",
      });
    }

    return res.json({
      success: true,
      message: "Transaction deleted successfully",
    });
  } catch (error) {
    console.error("Delete transaction error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to delete transaction.",
    });
  }
});

module.exports = router;
