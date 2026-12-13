const express = require("express");
const authenticateToken = require("../middleware/auth");

const SplitGroup = require("../models/SplitGroup");
const GroupMember = require("../models/GroupMember");
const GroupExpense = require("../models/GroupExpense");
const Transaction = require("../models/Transaction");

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

async function ensureUserHasGroup(userId) {
  let groups = await SplitGroup.find({ user_id: userId }).sort({ _id: 1 }).lean();

  if (groups.length === 0) {
    const created = await SplitGroup.create({ user_id: userId, name: "General" });
    groups = [
      {
        _id: created._id,
        id: created._id.toString(),
        name: "General",
        created_at: created.created_at,
      },
    ];
  } else {
    groups = groups.map((g) => ({ ...g, id: g._id.toString() }));
  }
  return groups;
}

async function resolveGroupId(userId, requestedGroupId) {
  const groups = await ensureUserHasGroup(userId);
  const parsedId = String(requestedGroupId || "").trim();
  if (parsedId && parsedId.length === 24) {
    const match = groups.find((g) => g.id === parsedId);
    if (match) return { groups, activeGroupId: match._id };
  }
  return { groups, activeGroupId: groups[0]._id };
}

function computeDebtSimplification(members, expenses) {
  const balances = new Map();

  members.forEach((m) => {
    balances.set(String(m._id || m.id), 0);
  });

  let totalSharedSpend = 0;

  expenses.forEach((exp) => {
    const amount = Number(exp.amount) || 0;
    if (amount <= 0) return;

    let splitIds = [];
    try {
      splitIds = Array.isArray(exp.split_member_ids)
        ? exp.split_member_ids.map(String)
        : JSON.parse(exp.split_member_ids || "[]").map(String);
    } catch {
      splitIds = [];
    }

    const payerId = String(exp.paid_by_member_id);
    const validSplitIds = splitIds.filter((id) => balances.has(id));
    if (!balances.has(payerId) || validSplitIds.length === 0) {
      return;
    }

    if (!exp.is_settlement) {
      totalSharedSpend += amount;
    }

    balances.set(payerId, balances.get(payerId) + amount);

    let customShares = null;
    if (exp.split_shares) {
      try {
        const parsed =
          typeof exp.split_shares === "object"
            ? exp.split_shares
            : JSON.parse(exp.split_shares);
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
        const shareVal = Number(
          customShares[String(memberId)] ?? customShares[memberId]
        );
        if (Number.isFinite(shareVal) && shareVal > 0) {
          balances.set(memberId, balances.get(memberId) - shareVal);
          applied = true;
        }
      });
      if (applied) return;
    }

    const share = amount / validSplitIds.length;
    validSplitIds.forEach((memberId) => {
      balances.set(memberId, balances.get(memberId) - share);
    });
  });

  const memberBalances = members.map((m) => {
    const mId = String(m._id || m.id);
    return {
      id: mId,
      name: m.name,
      avatarColor: m.avatar_color,
      netBalance: Math.round((balances.get(mId) || 0) * 100) / 100,
    };
  });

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

async function getSplitPayload(userId, requestedGroupId) {
  const { groups, activeGroupId } = await resolveGroupId(userId, requestedGroupId);

  const memberCountRows = await GroupMember.aggregate([
    { $match: { user_id: userId } },
    { $group: { _id: "$group_id", cnt: { $sum: 1 } } },
  ]);
  const groupCounts = new Map();
  memberCountRows.forEach((r) => groupCounts.set(String(r._id), r.cnt));

  const rawMembers = await GroupMember.find({
    user_id: userId,
    group_id: activeGroupId,
  })
    .sort({ _id: 1 })
    .lean();

  const members = rawMembers.map((m) => ({
    ...m,
    id: m._id.toString(),
  }));

  const rawExpenses = await GroupExpense.find({
    user_id: userId,
    group_id: activeGroupId,
  })
    .sort({ date: -1, _id: -1 })
    .lean();

  const memberLookup = new Map(members.map((m) => [m.id, m]));

  const expenses = rawExpenses.map((e) => {
    let splitMemberIds = [];
    try {
      splitMemberIds = Array.isArray(e.split_member_ids)
        ? e.split_member_ids.map(String)
        : JSON.parse(e.split_member_ids || "[]").map(String);
    } catch {
      splitMemberIds = [];
    }

    let splitShares = null;
    if (e.split_shares) {
      try {
        splitShares =
          typeof e.split_shares === "object"
            ? e.split_shares
            : JSON.parse(e.split_shares);
      } catch {
        splitShares = null;
      }
    }

    const paidByMemberIdStr = String(e.paid_by_member_id);

    return {
      id: e._id.toString(),
      groupId: e.group_id.toString(),
      title: e.title,
      amount: Number(e.amount),
      paidByMemberId: paidByMemberIdStr,
      paidByName: memberLookup.get(paidByMemberIdStr)?.name || "Member",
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
    activeGroupId: activeGroupId.toString(),
    members: members.map((m) => ({
      id: m.id,
      name: m.name,
      avatarColor: m.avatar_color,
      groupId: m.group_id.toString(),
    })),
    expenses,
    ...summary,
  };
}

router.get("/", async (req, res) => {
  try {
    const data = await getSplitPayload(req.user.id, req.query.groupId);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Fetch splits error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to load shared splits.",
    });
  }
});

router.post("/groups", async (req, res) => {
  try {
    const { name } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Please enter a group name (up to 60 characters).",
      });
    }

    const existingCount = await SplitGroup.countDocuments({ user_id: req.user.id });

    if (existingCount >= 15) {
      return res.status(400).json({
        success: false,
        message: "Maximum 15 split groups allowed.",
      });
    }

    const created = await SplitGroup.create({
      user_id: req.user.id,
      name: name.trim(),
    });

    const data = await getSplitPayload(req.user.id, created._id);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Create split group error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create split group.",
    });
  }
});

router.delete("/groups/:id", async (req, res) => {
  try {
    const groupId = req.params.id;
    if (!groupId || groupId.length !== 24) {
      return res.status(400).json({
        success: false,
        message: "Invalid group ID.",
      });
    }

    const totalGroups = await SplitGroup.countDocuments({ user_id: req.user.id });

    if (totalGroups <= 1) {
      return res.status(400).json({
        success: false,
        message: "You need at least one split group.",
      });
    }

    const deleted = await SplitGroup.findOneAndDelete({
      _id: groupId,
      user_id: req.user.id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: "Group not found.",
      });
    }

    await GroupMember.deleteMany({ group_id: groupId, user_id: req.user.id });
    await GroupExpense.deleteMany({ group_id: groupId, user_id: req.user.id });

    const data = await getSplitPayload(req.user.id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Delete split group error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to delete group.",
    });
  }
});

router.post("/members", async (req, res) => {
  try {
    const { name, avatarColor, groupId } = req.body || {};
    if (typeof name !== "string" || !name.trim() || name.trim().length > 60) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid member name (up to 60 characters).",
      });
    }

    const { activeGroupId } = await resolveGroupId(req.user.id, groupId);

    const existingCount = await GroupMember.countDocuments({
      user_id: req.user.id,
      group_id: activeGroupId,
    });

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

    await GroupMember.create({
      user_id: req.user.id,
      group_id: activeGroupId,
      name: name.trim(),
      avatar_color: safeColor,
    });

    const data = await getSplitPayload(req.user.id, activeGroupId);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Add split member error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to add group member.",
    });
  }
});

router.delete("/members/:id", async (req, res) => {
  try {
    const memberId = req.params.id;
    if (!memberId || memberId.length !== 24) {
      return res.status(400).json({
        success: false,
        message: "Invalid member ID.",
      });
    }

    const memberRow = await GroupMember.findOne({
      _id: memberId,
      user_id: req.user.id,
    }).lean();

    if (!memberRow) {
      return res.status(404).json({
        success: false,
        message: "Member not found.",
      });
    }

    await GroupMember.findOneAndDelete({ _id: memberId, user_id: req.user.id });

    const data = await getSplitPayload(req.user.id, memberRow.group_id);
    return res.json({ success: true, ...data });
  } catch (error) {
    console.error("Delete split member error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to remove member.",
    });
  }
});

router.post("/expenses", async (req, res) => {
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
    const payerIdStr = String(paidByMemberId || "").trim();

    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.trim().length > 140 ||
      !Number.isFinite(numAmount) ||
      numAmount <= 0 ||
      payerIdStr.length !== 24 ||
      !Array.isArray(splitMemberIds) ||
      splitMemberIds.length === 0
    ) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide a title, positive amount, payer, and at least one participant.",
      });
    }

    const { activeGroupId } = await resolveGroupId(req.user.id, groupId);

    const groupMembers = await GroupMember.find({
      user_id: req.user.id,
      group_id: activeGroupId,
    }).lean();
    const ownedIds = new Set(groupMembers.map((m) => m._id.toString()));

    const cleanSplitIds = [
      ...new Set(
        splitMemberIds.map((id) => String(id).trim()).filter((id) => ownedIds.has(id))
      ),
    ];

    if (!ownedIds.has(payerIdStr) || cleanSplitIds.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Selected group members do not belong to this group.",
      });
    }

    const roundedTotal = Number(numAmount.toFixed(2));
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
    }

    const safeDate =
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)
        ? date
        : new Date().toISOString().slice(0, 10);

    const cleanCategory =
      typeof category === "string" && category.trim()
        ? category.trim().slice(0, 80)
        : "Shared";

    await GroupExpense.create({
      user_id: req.user.id,
      group_id: activeGroupId,
      title: title.trim(),
      amount: roundedTotal,
      paid_by_member_id: payerIdStr,
      split_member_ids: cleanSplitIds,
      split_shares: cleanSharesMap,
      category: cleanCategory,
      date: safeDate,
      is_settlement: false,
    });

    let personalTransactionAdded = false;

    if (logPersonalShare) {
      const targetMemberId =
        personalMemberId && cleanSplitIds.includes(String(personalMemberId))
          ? String(personalMemberId)
          : cleanSplitIds.includes(payerIdStr)
            ? payerIdStr
            : cleanSplitIds[0];

      const myShare = cleanSharesMap
        ? Number(cleanSharesMap[String(targetMemberId)] || 0)
        : Math.round((roundedTotal / cleanSplitIds.length) * 100) / 100;

      if (myShare > 0) {
        await Transaction.create({
          title: `${title.trim()} (my share)`,
          amount: myShare,
          type: "expense",
          category: cleanCategory === "Shared" ? "Other" : cleanCategory,
          date: safeDate,
          user_id: req.user.id,
        });
        personalTransactionAdded = true;
      }
    }

    const data = await getSplitPayload(req.user.id, activeGroupId);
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

router.post("/settle", async (req, res) => {
  try {
    const { fromMemberId, toMemberId, amount, groupId } = req.body || {};
    const fromIdStr = String(fromMemberId || "").trim();
    const toIdStr = String(toMemberId || "").trim();
    const numAmount = Number(amount);

    if (
      fromIdStr.length !== 24 ||
      toIdStr.length !== 24 ||
      fromIdStr === toIdStr ||
      !Number.isFinite(numAmount) ||
      numAmount <= 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid settlement details.",
      });
    }

    const { activeGroupId } = await resolveGroupId(req.user.id, groupId);

    const members = await GroupMember.find({
      user_id: req.user.id,
      group_id: activeGroupId,
    }).lean();
    const byId = new Map(members.map((m) => [m._id.toString(), m]));

    if (!byId.has(fromIdStr) || !byId.has(toIdStr)) {
      return res.status(404).json({
        success: false,
        message: "Members not found in this group.",
      });
    }

    const title = `Settlement: ${byId.get(fromIdStr).name} → ${byId.get(toIdStr).name}`;
    const today = new Date().toISOString().slice(0, 10);

    await GroupExpense.create({
      user_id: req.user.id,
      group_id: activeGroupId,
      title,
      amount: Number(numAmount.toFixed(2)),
      paid_by_member_id: fromIdStr,
      split_member_ids: [toIdStr],
      category: "Settlement",
      date: today,
      is_settlement: true,
    });

    const data = await getSplitPayload(req.user.id, activeGroupId);
    return res.status(201).json({ success: true, ...data });
  } catch (error) {
    console.error("Settle split error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to record settlement.",
    });
  }
});

router.delete("/expenses/:id", async (req, res) => {
  try {
    const expenseId = req.params.id;
    if (!expenseId || expenseId.length !== 24) {
      return res.status(400).json({
        success: false,
        message: "Invalid expense ID.",
      });
    }

    const row = await GroupExpense.findOne({
      _id: expenseId,
      user_id: req.user.id,
    }).lean();

    if (!row) {
      return res.status(404).json({
        success: false,
        message: "Shared expense not found.",
      });
    }

    await GroupExpense.findOneAndDelete({ _id: expenseId, user_id: req.user.id });

    const data = await getSplitPayload(req.user.id, row.group_id);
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
