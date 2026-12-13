
const express = require("express");
const router = express.Router();

const db = require("../database");
const authenticateToken = require("../middleware/auth");

router.use(authenticateToken);

const ALLOWED_RECURRENCE = new Set(["none", "weekly", "monthly"]);

function normalizeRecurrenceInterval(raw) {
  const val = String(raw || "none").trim().toLowerCase();
  return ALLOWED_RECURRENCE.has(val) ? val : "none";
}

function addIntervalToIsoDate(isoDate, interval) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (interval === "weekly") {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    return dt.toISOString().slice(0, 10);
  }
  if (interval === "monthly") {
    const targetMonthIndex = m; // m is 1-based, so +1 month is index m
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = targetMonthIndex % 12;
    const lastDayOfTarget = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d, lastDayOfTarget);
    const dt = new Date(Date.UTC(targetYear, normalizedMonth, clampedDay));
    return dt.toISOString().slice(0, 10);
  }
  return null;
}

// Automatically materialize due recurring entries up to today (max 12 catch-up entries per template)
function materializeRecurringTransactions(userId) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const templates = db
    .prepare(
      `SELECT * FROM transactions
       WHERE user_id = ?
         AND is_recurring = 1
         AND recurrence_interval IN ('weekly', 'monthly')
         AND recurring_source_id IS NULL`
    )
    .all(userId);

  if (templates.length === 0) return;

  const latestChildStmt = db.prepare(
    `SELECT MAX(date) AS latestDate FROM transactions
     WHERE user_id = ? AND recurring_source_id = ?`
  );
  const existsStmt = db.prepare(
    `SELECT id FROM transactions
     WHERE user_id = ? AND (id = ? OR recurring_source_id = ?) AND date = ?
     LIMIT 1`
  );
  const insertStmt = db.prepare(
    `INSERT INTO transactions
     (title, amount, type, category, date, user_id, is_recurring, recurrence_interval, recurring_source_id)
     VALUES (?, ?, ?, ?, ?, ?, 0, 'none', ?)`
  );

  const runMaterialization = db.transaction(() => {
    for (const tpl of templates) {
      const latestRow = latestChildStmt.get(userId, tpl.id);
      let cursor = latestRow?.latestDate && latestRow.latestDate > tpl.date
        ? latestRow.latestDate
        : tpl.date;

      let safety = 0;
      while (safety < 12) {
        const nextDate = addIntervalToIsoDate(cursor, tpl.recurrence_interval);
        if (!nextDate || nextDate > todayIso) break;

        const alreadyExists = existsStmt.get(userId, tpl.id, tpl.id, nextDate);
        if (!alreadyExists) {
          insertStmt.run(
            tpl.title,
            tpl.amount,
            tpl.type,
            tpl.category || "Other",
            nextDate,
            userId,
            tpl.id
          );
        }
        cursor = nextDate;
        safety++;
      }
    }
  });

  runMaterialization();
}

// GET: Retrieve only the logged-in user's transactions
router.get("/", (req, res) => {
  try {
    materializeRecurringTransactions(req.user.id);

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
    const {
      title,
      amount,
      type,
      category,
      date,
      isRecurring = false,
      recurrenceInterval = "none",
    } = req.body || {};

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

    const cleanInterval = normalizeRecurrenceInterval(recurrenceInterval);
    const recurringFlag = Boolean(isRecurring) || cleanInterval !== "none" ? 1 : 0;
    const finalInterval = recurringFlag ? (cleanInterval === "none" ? "monthly" : cleanInterval) : "none";

    const result = db.prepare(`
      INSERT INTO transactions (
        title, amount, type, category, date, user_id, is_recurring, recurrence_interval
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      title.trim(),
      amount,
      type,
      category?.trim() || "Other",
      date,
      req.user.id,
      recurringFlag,
      finalInterval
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

    const {
      title,
      amount,
      type,
      category,
      date,
      isRecurring = false,
      recurrenceInterval = "none",
    } = req.body || {};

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

    const cleanInterval = normalizeRecurrenceInterval(recurrenceInterval);
    const recurringFlag = Boolean(isRecurring) || cleanInterval !== "none" ? 1 : 0;
    const finalInterval = recurringFlag ? (cleanInterval === "none" ? "monthly" : cleanInterval) : "none";

    const result = db.prepare(`
      UPDATE transactions
      SET title = ?, amount = ?, type = ?, category = ?, date = ?, is_recurring = ?, recurrence_interval = ?
      WHERE id = ? AND user_id = ?
    `).run(
      title.trim(),
      amount,
      type,
      category?.trim() || "Other",
      date,
      recurringFlag,
      finalInterval,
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
