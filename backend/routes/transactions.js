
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

// POST: Bulk import transactions from Bank CSV with automatic duplicate skipping
router.post("/bulk", (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows)
      ? req.body.rows
      : req.body?.transactions;

    if (!Array.isArray(rows) || rows.length === 0 || rows.length > 250) {
      return res.status(400).json({
        success: false,
        message: "Please provide between 1 and 250 transactions to import.",
      });
    }

    const insertStmt = db.prepare(`
      INSERT INTO transactions (title, amount, type, category, date, user_id)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const duplicateStmt = db.prepare(`
      SELECT id FROM transactions
      WHERE user_id = ? AND lower(title) = lower(?) AND amount = ? AND type = ? AND date = ?
      LIMIT 1
    `);

    let importedCount = 0;
    let skippedDuplicates = 0;
    let invalidCount = 0;

    const runImport = db.transaction(() => {
      for (const row of rows) {
        const title = typeof row?.title === "string" ? row.title.trim() : "";
        const amount = Number(row?.amount);
        const type = row?.type === "income" ? "income" : "expense";
        const category =
          typeof row?.category === "string" && row.category.trim()
            ? row.category.trim().slice(0, 100)
            : "Other";
        const date = typeof row?.date === "string" ? row.date.trim() : "";

        const validDate =
          /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isFinite(Date.parse(date + "T00:00:00Z")) &&
          new Date(date + "T00:00:00Z").toISOString().slice(0, 10) === date;

        if (
          !title ||
          title.length > 150 ||
          !Number.isFinite(amount) ||
          amount <= 0 ||
          !validDate
        ) {
          invalidCount++;
          continue;
        }

        const roundedAmount = Math.round(amount * 100) / 100;
        const exists = duplicateStmt.get(
          req.user.id,
          title,
          roundedAmount,
          type,
          date
        );

        if (exists) {
          skippedDuplicates++;
          continue;
        }

        insertStmt.run(
          title,
          roundedAmount,
          type,
          category,
          date,
          req.user.id
        );
        importedCount++;
      }
    });

    runImport();

    const transactions = db
      .prepare(
        `SELECT * FROM transactions WHERE user_id = ? ORDER BY date DESC, id DESC`
      )
      .all(req.user.id);

    return res.status(201).json({
      success: true,
      importedCount,
      skippedDuplicates,
      invalidCount,
      transactions,
    });
  } catch (error) {
    console.error("Bulk import error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to import CSV transactions.",
    });
  }
});

// PUT: Update only the logged-in user's transaction
router.put("/:id", (req, res) => {
  try {
    const transactionId = Number(req.params.id);

    if (!Number.isSafeInteger(transactionId) || transactionId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID.",
      });
    }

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
      UPDATE transactions
      SET title = ?, amount = ?, type = ?, category = ?, date = ?
      WHERE id = ? AND user_id = ?
    `).run(
      title.trim(),
      amount,
      type,
      category?.trim() || "Other",
      date,
      transactionId,
      req.user.id
    );

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found.",
      });
    }

    const transaction = db.prepare(`
      SELECT * FROM transactions
      WHERE id = ? AND user_id = ?
    `).get(transactionId, req.user.id);

    return res.json({
      success: true,
      message: "Transaction updated successfully",
      transaction,
    });
  } catch (error) {
    console.error("Update transaction error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update transaction.",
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
