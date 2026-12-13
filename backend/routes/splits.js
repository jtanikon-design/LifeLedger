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

function ensureUserHasGroup(userId) {
  let groups = db
    .prepare(
      `SELECT id, name, created_at
       FROM split_groups
       WHERE user_id = ?
       ORDER BY id ASC`
    )
    .all(userId);

  if (groups.length === 0) {
    const created = db
      .prepare(`INSERT INTO split_groups (user_id, name) VALUES (?, 'General')`)
      .run(userId);
    groups = [
      {
        id: created.lastInsertRowid,
        name: "General",
        created_at: new Date().toISOString(),
      },
    ];
  }
  return groups;
}

function resolveGroupId(userId, requestedGroupId) {
  const groups = ensureUserHasGroup(userId);
  const parsed = Number(requestedGroupId);
  if (Number.isSafeInteger(parsed) && parsed > 0) {
    const match = groups.find((g) => g.id === parsed);
    if (match) return { groups, activeGroupId: match.id };
  }
  return { groups, activeGroupId: groups[0].id };
}

/**
 * Computes net balances and the minimum number of transfers needed to settle a group.
 * Supports both equal splits and custom exact-amount shares (split_shares JSON).
 */
function computeDebtSimplification(members, expenses) {
  const balances = new Map();

  members.forEach((m) => {
    balances.set(m.id, 0);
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

    // Credit payer with full amount paid
    balances.set(
      exp.paid_by_member_id,
      balances.get(exp.paid_by_member_id) + amount
    );

    // Check for custom exact shares
    let customShares = null;
    if (exp.split_shares) {
      try {
        const parsed = JSON.parse(exp.split_shares);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          customShares = parsed;
        }
      } catch {
        customShares = null;
      }
    }

    if (customShares) {
      let applied = false;
      validSplitIds.forEach((memberId) => {
        const shareVal = Number(customShares[String(memberId)] ?? customShares[memberId]);
        if (Number.isFinite(shareVal) && shareVal > 0) {
          balances.set(memberId, balances.get(memberId) - shareVal);
          applied = true;
        }
      });
      if (applied) return;
    }

    // Equal split fallback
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

  const debtors = [];
  const creditors = [];

  memberBalances.forEach((entry) => {
    if (entry.netBalance < -0.01) {
      debtors.push({ ...entry, remaining: Math.abs(entry.netBalance) });
    } else if (entry.netBalance > 0.01) {
      creditors.push({ ...entry, remaining: entry.netBalance });
    }
  });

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

function getSplitPayload(userId, requestedGroupId) {
  const { groups, activeGroupId } = resolveGroupId(userId, requestedGroupId);

  const groupCounts = new Map();
  const memberCountRows = db
    .prepare(
      `SELECT group_id, COUNT(*) AS cnt FROM group_members
       WHERE user_id = ? GROUP BY group_id`
    )
    .all(userId);
  memberCountRows.forEach((r) => groupCounts.set(r.group_id, r.cnt));

  const members = db
    .prepare(
      `SELECT id, name, avatar_color, group_id, created_at
       FROM group_members
       WHERE user_id = ? AND group_id = ?
       ORDER BY id ASC`
    )
    .all(userId, activeGroupId);

  const rawExpenses = db
    .prepare(
      `SELECT *
       FROM group_expenses
       WHERE user_id = ? AND group_id = ?
       ORDER BY date DESC, id DESC`
    )
    .all(userId, activeGroupId);

  const memberLookup = new Map(members.map((m) => [m.id, m]));

  const expenses = rawExpenses.map((e) => {
    let splitMemberIds = [];
    try {
      splitMemberIds = JSON.parse(e.split_member_ids || "[]");
    } catch {
      splitMemberIds = [];
    }

    let splitShares = null;
    if (e.split_shares) {
      try {
        splitShares = JSON.parse(e.split_shares);
      } catch {
        splitShares = null;
      }
    }

    return {
      id: e.id,
      groupId: e.group_id,
      title: e.title,
      amount: Number(e.amount),
      paidByMemberId: e.paid_by_member_id,
      paidByName: memberLookup.get(e.paid_by_member_id)?.name || "Member",
      splitMemberIds,
      splitMemberNames: splitMemberIds
        .map((id) => memberLookup.get(id)?.name)
        .filter(Boolean),
      splitShares,
      splitMode: splitShares ? "exact" : "equal",
      category: e.category || "Shared",
      date: e.date,
      isSettlement: Boolean(e.is_settlement),
    };
  });

  const summary = computeDebtSimplification(members, rawExpenses);

  return {
    groups: groups.map((g) => ({
      id: g.id,
      name: g.name,
      memberCount: groupCounts.get(g.id) || 0,
    })),
    activeGroupId,
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      avatarColor: m.avatar_color,
      groupId: m.group_id,
    })),
    expenses,
    ...summary,
  };
}

// GET /api/splits?groupId=...
router.get("/", (req, res) => {
  try {
    const data = getSplitPayload(req.user.id, req.query.groupId);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Fetch splits error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load shared splits.",
    });
  }
});

// POST /api/splits/groups
router.post("/groups", (req, res) => {
  try {
    const { name } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Please enter a group name (up to 60 characters).",
      });
    }

    const existingCount = db
      .prepare("SELECT COUNT(*) as count FROM split_groups WHERE user_id = ?")
      .get(req.user.id).count;

    if (existingCount >= 15) {
      return res.status(400).json({
        success: false,
        message: "Maximum 15 split groups allowed.",
      });
    }

    const created = db
      .prepare(`INSERT INTO split_groups (user_id, name) VALUES (?, ?)`)
      .run(req.user.id, name.trim());

    const data = getSplitPayload(req.user.id, created.lastInsertRowid);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Create split group error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create split group.",
    });
  }
});

// DELETE /api/splits/groups/:id
router.delete("/groups/:id", (req, res) => {
  try {
    const groupId = Number(req.params.id);
    if (!Number.isSafeInteger(groupId) || groupId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID.",
      });
    }

    const totalGroups = db
      .prepare("SELECT COUNT(*) as count FROM split_groups WHERE user_id = ?")
      .get(req.user.id).count;

    if (totalGroups <= 1) {
      return res.status(400).json({
        success: false,
        message: "You need at least one split group.",
      });
    }

    const result = db
      .prepare("DELETE FROM split_groups WHERE id = ? AND user_id = ?")
      .run(groupId, req.user.id);

    if (result.changes === 0) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    const data = getSplitPayload(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Delete split group error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete group.",
    });
  }
});

// POST /api/splits/members
router.post("/members", (req, res) => {
  try {
    const { name, avatarColor, groupId } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid member name (up to 60 characters).",
      });
    }

    const { activeGroupId } = resolveGroupId(req.user.id, groupId);

    const existingCount = db
      .prepare(
        "SELECT COUNT(*) as count FROM group_members WHERE user_id = ? AND group_id = ?"
      )
      .get(req.user.id, activeGroupId).count;

    if (existingCount >= 25) {
      return res.status(400).json({
        success: false,
        message: "Maximum 25 members per group.",
      });
    }

    const safeColor =
      typeof avatarColor === "string" && /^#[0-9a-fA-F]{6}$/.test(avatarColor)
        ? avatarColor
        : MEMBER_COLORS[existingCount % MEMBER_COLORS.length];

    db.prepare(
      `INSERT INTO group_members (user_id, group_id, name, avatar_color)
       VALUES (?, ?, ?, ?)`
    ).run(req.user.id, activeGroupId, name.trim(), safeColor);

    const data = getSplitPayload(req.user.id, activeGroupId);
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

    const memberRow = db
      .prepare("SELECT group_id FROM group_members WHERE id = ? AND user_id = ?")
      .get(memberId, req.user.id);

    if (!memberRow) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    db.prepare("DELETE FROM group_members WHERE id = ? AND user_id = ?").run(
      memberId,
      req.user.id
    );

    const data = getSplitPayload(req.user.id, memberRow.group_id);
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
    const {
      groupId,
      title,
      amount,
      paidByMemberId,
      splitMemberIds,
      splitMode = "equal",
      splitShares = null,
      category,
      date,
      logPersonalShare = false,
      personalMemberId = null,
    } = req.body || {};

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
        message:
          "Please provide a title, positive amount, payer, and at least one participant.",
      });
    }

    const { activeGroupId } = resolveGroupId(req.user.id, groupId);

    const groupMembers = db
      .prepare(
        "SELECT id, name FROM group_members WHERE user_id = ? AND group_id = ?"
      )
      .all(req.user.id, activeGroupId);
    const ownedIds = new Set(groupMembers.map((m) => m.id));

    const cleanSplitIds = [
      ...new Set(splitMemberIds.map(Number).filter((id) => ownedIds.has(id))),
    ];

    if (!ownedIds.has(payerId) || cleanSplitIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Selected group members do not belong to this group.",
      });
    }

    const roundedTotal = Number(numAmount.toFixed(2));
    let cleanSharesJson = null;
    let cleanSharesMap = null;

    if (splitMode === "exact" && splitShares && typeof splitShares === "object") {
      cleanSharesMap = {};
      let sum = 0;
      for (const id of cleanSplitIds) {
        const val = Number(splitShares[String(id)] ?? splitShares[id] ?? 0);
        if (!Number.isFinite(val) || val < 0) {
          return res.status(400).json({
            success: false,
            message: "Each custom share must be a valid non-negative number.",
          });
        }
        const roundedVal = Math.round(val * 100) / 100;
        cleanSharesMap[String(id)] = roundedVal;
        sum += roundedVal;
      }

      if (Math.abs(sum - roundedTotal) > 0.05) {
        return res.status(400).json({
          success: false,
          message: `Exact split amounts (${sum.toFixed(2)}) must add up to the total (${roundedTotal.toFixed(2)}).`,
        });
      }
      cleanSharesJson = JSON.stringify(cleanSharesMap);
    }

    const safeDate =
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : new Date().toISOString().slice(0, 10);

    const cleanCategory =
      typeof category === "string" && category.trim()
        ? category.trim().slice(0, 80)
        : "Shared";

    let personalTransactionAdded = false;

    const saveSplit = db.transaction(() => {
      db.prepare(
        `INSERT INTO group_expenses
         (user_id, group_id, title, amount, paid_by_member_id, split_member_ids, split_shares, category, date, is_settlement)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
      ).run(
        req.user.id,
        activeGroupId,
        title.trim(),
        roundedTotal,
        payerId,
        JSON.stringify(cleanSplitIds),
        cleanSharesJson,
        cleanCategory,
        safeDate
      );

      if (logPersonalShare) {
        const targetMemberId =
          personalMemberId && cleanSplitIds.includes(Number(personalMemberId))
            ? Number(personalMemberId)
            : cleanSplitIds.includes(payerId)
              ? payerId
              : cleanSplitIds[0];

        const myShare = cleanSharesMap
          ? Number(cleanSharesMap[String(targetMemberId)] || 0)
          : Math.round((roundedTotal / cleanSplitIds.length) * 100) / 100;

        if (myShare > 0) {
          db.prepare(
            `INSERT INTO transactions (title, amount, type, category, date, user_id)
             VALUES (?, ?, 'expense', ?, ?, ?)`
          ).run(
            `${title.trim()} (my share)`,
            myShare,
            cleanCategory === "Shared" ? "Other" : cleanCategory,
            safeDate,
            req.user.id
          );
          personalTransactionAdded = true;
        }
      }
    });

    saveSplit();

    const data = getSplitPayload(req.user.id, activeGroupId);
    return res
      .status(201)
      .json({ success: true, personalTransactionAdded, ...data });
  } catch (error) {
    console.error("Create split expense error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to save shared expense.",
    });
  }
});

// POST /api/splits/settle
router.post("/settle", (req, res) => {
  try {
    const { fromMemberId, toMemberId, amount, groupId } = req.body || {};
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

    const { activeGroupId } = resolveGroupId(req.user.id, groupId);

    const members = db
      .prepare(
        "SELECT id, name FROM group_members WHERE user_id = ? AND group_id = ?"
      )
      .all(req.user.id, activeGroupId);
    const byId = new Map(members.map((m) => [m.id, m]));

    if (!byId.has(fromId) || !byId.has(toId)) {
      return res.status(404).json({
        success: false,
        message: "Members not found in this group.",
      });
    }

    const title = `Settlement: ${byId.get(fromId).name} → ${byId.get(toId).name}`;
    const today = new Date().toISOString().slice(0, 10);

    db.prepare(
      `INSERT INTO group_expenses
       (user_id, group_id, title, amount, paid_by_member_id, split_member_ids, category, date, is_settlement)
       VALUES (?, ?, ?, ?, ?, ?, 'Settlement', ?, 1)`
    ).run(
      req.user.id,
      activeGroupId,
      title,
      Number(numAmount.toFixed(2)),
      fromId,
      JSON.stringify([toId]),
      today
    );

    const data = getSplitPayload(req.user.id, activeGroupId);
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

    const row = db
      .prepare("SELECT group_id FROM group_expenses WHERE id = ? AND user_id = ?")
      .get(expenseId, req.user.id);

    if (!row) {
      return res.status(404).json({
        success: false,
        message: "Shared expense not found.",
      });
    }

    db.prepare("DELETE FROM group_expenses WHERE id = ? AND user_id = ?").run(
      expenseId,
      req.user.id
    );

    const data = getSplitPayload(req.user.id, row.group_id);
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
