const express = require("express");
const db = require("../database");
const authenticateToken = require("../middleware/auth");

const router = express.Router();
router.use(authenticateToken);

const MEMBER_COLORS = [
  "#ff5226",
  "#10d990",
  "#9b6dff",
  "#facc15",
  "#38bdf8",
  "#ec4899",
  "#fb923c",
  "#14b8a6",
];

/**
 * Greedy Debt Simplification Algorithm
 * Computes the minimum number of peer-to-peer transfers to settle all net balances.
 * Time Complexity: O(N log N) where N is the number of group members.
 */
function computeDebtSimplification(members, expenses) {
  const balances = new Map();
  const memberMap = new Map();

  members.forEach((m) => {
    balances.set(m.id, 0);
    memberMap.set(m.id, m);
  });

  let totalSharedSpend = 0;

  expenses.forEach((exp) => {
    const amount = Number(exp.amount) || 0;
    if (amount <= 0) return;

    let splitIds = [];
    try {
      splitIds = JSON.parse(exp.split_member_ids || "[]");
    } catch {
      splitIds = [];
    }

    const validSplitIds = splitIds.filter((id) => balances.has(id));
    if (!balances.has(exp.paid_by_member_id) || validSplitIds.length === 0) {
      return;
    }

    if (!exp.is_settlement) {
      totalSharedSpend += amount;
    }

    // Payer is credited with the full amount paid
    balances.set(
      exp.paid_by_member_id,
      balances.get(exp.paid_by_member_id) + amount
    );

    // Each participant in the split owes an equal share
    const share = amount / validSplitIds.length;
    validSplitIds.forEach((memberId) => {
      balances.set(memberId, balances.get(memberId) - share);
    });
  });

  const memberBalances = members.map((m) => ({
    id: m.id,
    name: m.name,
    avatarColor: m.avatar_color,
    netBalance: Math.round((balances.get(m.id) || 0) * 100) / 100,
  }));

  // Partition into debtors (negative balance) and creditors (positive balance)
  const debtors = [];
  const creditors = [];

  memberBalances.forEach((entry) => {
    if (entry.netBalance < -0.01) {
      debtors.push({ ...entry, remaining: Math.abs(entry.netBalance) });
    } else if (entry.netBalance > 0.01) {
      creditors.push({ ...entry, remaining: entry.netBalance });
    }
  });

  // Sort descending by magnitude for minimal transfers
  debtors.sort((a, b) => b.remaining - a.remaining);
  creditors.sort((a, b) => b.remaining - a.remaining);

  const settlements = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];
    const transferAmount = Math.min(debtor.remaining, creditor.remaining);

    if (transferAmount > 0.01) {
      settlements.push({
        fromMemberId: debtor.id,
        fromName: debtor.name,
        fromColor: debtor.avatarColor,
        toMemberId: creditor.id,
        toName: creditor.name,
        toColor: creditor.avatarColor,
        amount: Math.round(transferAmount * 100) / 100,
      });
    }

    debtor.remaining -= transferAmount;
    creditor.remaining -= transferAmount;

    if (debtor.remaining <= 0.01) i++;
    if (creditor.remaining <= 0.01) j++;
  }

  return {
    totalSharedSpend: Math.round(totalSharedSpend * 100) / 100,
    memberBalances,
    settlements,
  };
}

function getSplitPayload(userId) {
  const members = db
    .prepare(
      `SELECT id, name, avatar_color, created_at
       FROM group_members
       WHERE user_id = ?
       ORDER BY id ASC`
    )
    .all(userId);

  const rawExpenses = db
    .prepare(
      `SELECT *
       FROM group_expenses
       WHERE user_id = ?
       ORDER BY date DESC, id DESC`
    )
    .all(userId);

  const memberLookup = new Map(members.map((m) => [m.id, m]));

  const expenses = rawExpenses.map((e) => {
    let splitMemberIds = [];
    try {
      splitMemberIds = JSON.parse(e.split_member_ids || "[]");
    } catch {
      splitMemberIds = [];
    }

    return {
      id: e.id,
      title: e.title,
      amount: Number(e.amount),
      paidByMemberId: e.paid_by_member_id,
      paidByName: memberLookup.get(e.paid_by_member_id)?.name || "Member",
      splitMemberIds,
      splitMemberNames: splitMemberIds
        .map((id) => memberLookup.get(id)?.name)
        .filter(Boolean),
      category: e.category || "Shared",
      date: e.date,
      isSettlement: Boolean(e.is_settlement),
    };
  });

  const summary = computeDebtSimplification(members, rawExpenses);

  return {
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      avatarColor: m.avatar_color,
    })),
    expenses,
    ...summary,
  };
}

// GET /api/splits
router.get("/", (req, res) => {
  try {
    const data = getSplitPayload(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Fetch splits error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load shared splits.",
    });
  }
});

// POST /api/splits/members
router.post("/members", (req, res) => {
  try {
    const { name, avatarColor } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid member name (up to 60 characters).",
      });
    }

    const existingCount = db
      .prepare("SELECT COUNT(*) as count FROM group_members WHERE user_id = ?")
      .get(req.user.id).count;

    if (existingCount >= 25) {
      return res.status(400).json({
        success: false,
        message: "Maximum 25 members per group workspace.",
      });
    }

    const safeColor =
      typeof avatarColor === "string" && /^#[0-9a-fA-F]{6}$/.test(avatarColor)
        ? avatarColor
        : MEMBER_COLORS[existingCount % MEMBER_COLORS.length];

    db.prepare(
      `INSERT INTO group_members (user_id, name, avatar_color)
       VALUES (?, ?, ?)`
    ).run(req.user.id, name.trim(), safeColor);

    const data = getSplitPayload(req.user.id);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Add split member error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to add group member.",
    });
  }
});

// DELETE /api/splits/members/:id
router.delete("/members/:id", (req, res) => {
  try {
    const memberId = Number(req.params.id);
    if (!Number.isSafeInteger(memberId) || memberId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID.",
      });
    }

    const result = db
      .prepare("DELETE FROM group_members WHERE id = ? AND user_id = ?")
      .run(memberId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    const data = getSplitPayload(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Delete split member error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove member.",
    });
  }
});

// POST /api/splits/expenses
router.post("/expenses", (req, res) => {
  try {
    const { title, amount, paidByMemberId, splitMemberIds, category, date } =
      req.body || {};

    const numAmount = Number(amount);
    const payerId = Number(paidByMemberId);

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 140 ||
      !Number.isFinite(numAmount) ||
      numAmount <= 0 ||
      !Number.isSafeInteger(payerId) ||
      !Array.isArray(splitMemberIds) ||
      splitMemberIds.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a title, positive amount, payer, and at least one participant.",
      });
    }

    const userMembers = db
      .prepare("SELECT id FROM group_members WHERE user_id = ?")
      .all(req.user.id);
    const ownedIds = new Set(userMembers.map((m) => m.id));

    const cleanSplitIds = [
      ...new Set(splitMemberIds.map(Number).filter((id) => ownedIds.has(id))),
    ];

    if (!ownedIds.has(payerId) || cleanSplitIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Selected group members do not belong to your workspace.",
      });
    }

    const safeDate =
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : new Date().toISOString().slice(0, 10);

    db.prepare(
      `INSERT INTO group_expenses
       (user_id, title, amount, paid_by_member_id, split_member_ids, category, date, is_settlement)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
    ).run(
      req.user.id,
      title.trim(),
      Number(numAmount.toFixed(2)),
      payerId,
      JSON.stringify(cleanSplitIds),
      typeof category === "string" && category.trim()
        ? category.trim().slice(0, 80)
        : "Shared",
      safeDate
    );

    const data = getSplitPayload(req.user.id);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Create split expense error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save shared expense.",
    });
  }
});

// POST /api/splits/settle (Record a simplified settlement transfer between two members)
router.post("/settle", (req, res) => {
  try {
    const { fromMemberId, toMemberId, amount } = req.body || {};
    const fromId = Number(fromMemberId);
    const toId = Number(toMemberId);
    const numAmount = Number(amount);

    if (
      !Number.isSafeInteger(fromId) ||
      !Number.isSafeInteger(toId) ||
      fromId === toId ||
      !Number.isFinite(numAmount) ||
      numAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid settlement details.",
      });
    }

    const members = db
      .prepare("SELECT id, name FROM group_members WHERE user_id = ?")
      .all(req.user.id);
    const byId = new Map(members.map((m) => [m.id, m]));

    if (!byId.has(fromId) || !byId.has(toId)) {
      return res.status(404).json({
        success: false,
        message: "Members not found.",
      });
    }

    const title = `Settlement: ${byId.get(fromId).name} → ${byId.get(toId).name}`;
    const today = new Date().toISOString().slice(0, 10);

    // Debtor pays creditor -> payer is fromId, split solely on toId
    db.prepare(
      `INSERT INTO group_expenses
       (user_id, title, amount, paid_by_member_id, split_member_ids, category, date, is_settlement)
       VALUES (?, ?, ?, ?, ?, 'Settlement', ?, 1)`
    ).run(
      req.user.id,
      title,
      Number(numAmount.toFixed(2)),
      fromId,
      JSON.stringify([toId]),
      today
    );

    const data = getSplitPayload(req.user.id);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Settle split error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to record settlement.",
    });
  }
});

// DELETE /api/splits/expenses/:id
router.delete("/expenses/:id", (req, res) => {
  try {
    const expenseId = Number(req.params.id);
    if (!Number.isSafeInteger(expenseId) || expenseId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense ID.",
      });
    }

    const result = db
      .prepare("DELETE FROM group_expenses WHERE id = ? AND user_id = ?")
      .run(expenseId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Shared expense not found.",
      });
    }

    const data = getSplitPayload(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Delete split expense error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete shared expense.",
    });
  }
});

module.exports = router;
