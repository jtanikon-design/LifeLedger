const express = require("express");
const router = express.Router();

const Transaction = require("../models/Transaction");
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
    const targetMonthIndex = m;
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    const normalizedMonth = targetMonthIndex % 12;
    const lastDayOfTarget = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d, lastDayOfTarget);
    const dt = new Date(Date.UTC(targetYear, normalizedMonth, clampedDay));
    return dt.toISOString().slice(0, 10);
  }
  return null;
}

async function materializeRecurringTransactions(userId) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const templates = await Transaction.find({
    user_id: userId,
    is_recurring: true,
    recurrence_interval: { $in: ["weekly", "monthly"] },
    recurring_source_id: null,
  }).lean();

  if (templates.length === 0) return;

  for (const tpl of templates) {
    const latestChild = await Transaction.findOne({
      user_id: userId,
      recurring_source_id: tpl._id,
    })
      .sort({ date: -1 })
      .lean();

    let cursor =
      latestChild?.date && latestChild.date > tpl.date
        ? latestChild.date
        : tpl.date;

    let safety = 0;
    while (safety < 12) {
      const nextDate = addIntervalToIsoDate(cursor, tpl.recurrence_interval);
      if (!nextDate || nextDate > todayIso) break;

      const alreadyExists = await Transaction.findOne({
        user_id: userId,
        $or: [{ _id: tpl._id }, { recurring_source_id: tpl._id }],
        date: nextDate,
      }).lean();

      if (!alreadyExists) {
        await Transaction.create({
          title: tpl.title,
          amount: tpl.amount,
          type: tpl.type,
          category: tpl.category || "Other",
          date: nextDate,
          user_id: userId,
          is_recurring: false,
          recurrence_interval: "none",
          recurring_source_id: tpl._id,
        });
      }
      cursor = nextDate;
      safety++;
    }
  }
}

// GET
router.get("/", async (req, res) => {
  try {
    await materializeRecurringTransactions(req.user.id);

    const rawTx = await Transaction.find({ user_id: req.user.id })
      .sort({ date: -1, _id: -1 })
      .lean();

    const transactions = rawTx.map((t) => ({ ...t, id: t._id.toString() }));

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

// POST
router.post("/", async (req, res) => {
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
    const recurringFlag = Boolean(isRecurring) || cleanInterval !== "none";
    const finalInterval = recurringFlag
      ? cleanInterval === "none"
        ? "monthly"
        : cleanInterval
      : "none";

    const created = await Transaction.create({
      title: title.trim(),
      amount,
      type,
      category: category?.trim() || "Other",
      date,
      user_id: req.user.id,
      is_recurring: recurringFlag,
      recurrence_interval: finalInterval,
    });

    const transaction = created.toJSON();
    transaction.id = transaction._id.toString();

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

// POST /bulk
router.post("/bulk", async (req, res) => {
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

    let importedCount = 0;
    let skippedDuplicates = 0;
    let invalidCount = 0;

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
      const exists = await Transaction.findOne({
        user_id: req.user.id,
        title: { $regex: new RegExp(`^${title}$`, "i") },
        amount: roundedAmount,
        type,
        date,
      }).lean();

      if (exists) {
        skippedDuplicates++;
        continue;
      }

      await Transaction.create({
        title,
        amount: roundedAmount,
        type,
        category,
        date,
        user_id: req.user.id,
      });
      importedCount++;
    }

    const rawTx = await Transaction.find({ user_id: req.user.id })
      .sort({ date: -1, _id: -1 })
      .lean();
    const transactions = rawTx.map((t) => ({ ...t, id: t._id.toString() }));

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

// PUT
router.put("/:id", async (req, res) => {
  try {
    const transactionId = req.params.id;

    if (!transactionId || transactionId.length !== 24) {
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
    const recurringFlag = Boolean(isRecurring) || cleanInterval !== "none";
    const finalInterval = recurringFlag
      ? cleanInterval === "none"
        ? "monthly"
        : cleanInterval
      : "none";

    const updated = await Transaction.findOneAndUpdate(
      { _id: transactionId, user_id: req.user.id },
      {
        title: title.trim(),
        amount,
        type,
        category: category?.trim() || "Other",
        date,
        is_recurring: recurringFlag,
        recurrence_interval: finalInterval,
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({
        success: false,
        message: "Transaction not found.",
      });
    }

    const transaction = updated.toJSON();
    transaction.id = transaction._id.toString();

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

// DELETE
router.delete("/:id", async (req, res) => {
  try {
    const transactionId = req.params.id;

    if (!transactionId || transactionId.length !== 24) {
      return res.status(400).json({
        success: false,
        message: "Invalid transaction ID.",
      });
    }

    const deleted = await Transaction.findOneAndDelete({
      _id: transactionId,
      user_id: req.user.id,
    });

    if (!deleted) {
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
