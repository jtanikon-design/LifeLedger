const fs = require("fs");
const path = require("path");
const Database = require("better-sqlite3");
const mongoose = require("mongoose");
require("dotenv").config();

const User = require("./models/User");
const Profile = require("./models/Profile");
const Preferences = require("./models/Preferences");
const Transaction = require("./models/Transaction");
const Budget = require("./models/Budget");
const Goal = require("./models/Goal");
const SplitGroup = require("./models/SplitGroup");
const GroupMember = require("./models/GroupMember");
const GroupExpense = require("./models/GroupExpense");
const FinancialHealthHistory = require("./models/FinancialHealthHistory");

async function runMigration(sqliteDbPath = path.join(__dirname, "lifeledger.db")) {
  console.log("=== LifeLedger SQLite to MongoDB Atlas Migration Utility ===");

  if (!fs.existsSync(sqliteDbPath)) {
    console.log(`No SQLite database found at ${sqliteDbPath}. Nothing to migrate.`);
    return { success: true, message: "No SQLite database found." };
  }

  const mongoUri = process.env.MONGODB_URI || process.env.MONGO_URI;
  if (!mongoUri) {
    throw new Error("MONGODB_URI environment variable is not defined.");
  }

  console.log("Connecting to MongoDB Atlas...");
  await mongoose.connect(mongoUri, { serverSelectionTimeoutMS: 15000 });
  console.log("Connected to MongoDB Atlas successfully.");

  const sqlite = new Database(sqliteDbPath, { readonly: true });

  const summary = {
    sourceDbPath: sqliteDbPath,
    users: { source: 0, migrated: 0, skipped: 0 },
    transactions: { source: 0, migrated: 0, skipped: 0 },
    budgets: { source: 0, migrated: 0, skipped: 0 },
    goals: { source: 0, migrated: 0, skipped: 0 },
    splitGroups: { source: 0, migrated: 0, skipped: 0 },
    groupMembers: { source: 0, migrated: 0, skipped: 0 },
    groupExpenses: { source: 0, migrated: 0, skipped: 0 },
    financialHealth: { source: 0, migrated: 0, skipped: 0 },
    errors: [],
  };

  try {
    // 1. Migrate Users
    const sqliteUsers = sqlite.prepare("SELECT * FROM users").all();
    summary.users.source = sqliteUsers.length;
    const userIdMap = new Map(); // sqliteId -> mongoObjectId

    for (const su of sqliteUsers) {
      let user = await User.findOne({ email: su.email.toLowerCase() });
      if (!user) {
        user = await User.create({
          name: su.name,
          email: su.email.toLowerCase(),
          password_hash: su.password_hash,
          created_at: su.created_at ? new Date(su.created_at) : new Date(),
        });
        summary.users.migrated++;
      } else {
        summary.users.skipped++;
      }
      userIdMap.set(su.id, user._id);
    }

    // 2. Migrate Profiles
    try {
      const sqliteProfiles = sqlite.prepare("SELECT * FROM profiles").all();
      for (const sp of sqliteProfiles) {
        const mongoUserId = userIdMap.get(sp.user_id);
        if (mongoUserId) {
          await Profile.findOneAndUpdate(
            { user_id: mongoUserId },
            { name: sp.name, email: sp.email.toLowerCase(), created_at: sp.created_at ? new Date(sp.created_at) : new Date() },
            { upsert: true, new: true }
          );
        }
      }
    } catch (e) {
      console.log("Profiles table note:", e.message);
    }

    // 3. Migrate Preferences
    try {
      const sqlitePrefs = sqlite.prepare("SELECT * FROM preferences").all();
      for (const spref of sqlitePrefs) {
        const mongoUserId = userIdMap.get(spref.user_id);
        if (mongoUserId) {
          let curated = null;
          if (spref.curated_profile) {
            try {
              curated = typeof spref.curated_profile === "object" ? spref.curated_profile : JSON.parse(spref.curated_profile);
            } catch {
              curated = null;
            }
          }
          await Preferences.findOneAndUpdate(
            { user_id: mongoUserId },
            {
              currency: spref.currency || "USD",
              theme: spref.theme || "dark",
              lifestyle_mode: spref.lifestyle_mode || "individual",
              notifications: Boolean(spref.notifications),
              budget_alerts: Boolean(spref.budget_alerts),
              goal_alerts: Boolean(spref.goal_alerts),
              weekly_report: Boolean(spref.weekly_report),
              curated_profile: curated,
              survey_completed: Boolean(spref.survey_completed),
            },
            { upsert: true, new: true }
          );
        }
      }
    } catch (e) {
      console.log("Preferences table note:", e.message);
    }

    // 4. Migrate Transactions
    const sqliteTxs = sqlite.prepare("SELECT * FROM transactions").all();
    summary.transactions.source = sqliteTxs.length;
    const txIdMap = new Map(); // sqliteTxId -> mongoObjectId

    // First pass without recurring_source_id
    for (const st of sqliteTxs) {
      const mongoUserId = userIdMap.get(st.user_id);
      if (!mongoUserId) continue;

      let tx = await Transaction.findOne({
        user_id: mongoUserId,
        title: st.title,
        amount: st.amount,
        type: st.type,
        date: st.date,
      });

      if (!tx) {
        tx = await Transaction.create({
          user_id: mongoUserId,
          title: st.title,
          amount: st.amount,
          type: st.type,
          category: st.category || "Other",
          date: st.date,
          is_recurring: Boolean(st.is_recurring),
          recurrence_interval: st.recurrence_interval || "none",
          created_at: st.created_at ? new Date(st.created_at) : new Date(),
        });
        summary.transactions.migrated++;
      } else {
        summary.transactions.skipped++;
      }
      txIdMap.set(st.id, tx._id);
    }

    // Second pass for recurring_source_id mapping
    for (const st of sqliteTxs) {
      if (st.recurring_source_id) {
        const mongoTxId = txIdMap.get(st.id);
        const mongoSourceId = txIdMap.get(st.recurring_source_id);
        if (mongoTxId && mongoSourceId) {
          await Transaction.findByIdAndUpdate(mongoTxId, { recurring_source_id: mongoSourceId });
        }
      }
    }

    // 5. Migrate Budgets
    const sqliteBudgets = sqlite.prepare("SELECT * FROM budgets").all();
    summary.budgets.source = sqliteBudgets.length;
    for (const sb of sqliteBudgets) {
      const mongoUserId = userIdMap.get(sb.user_id);
      if (!mongoUserId) continue;

      const exists = await Budget.findOne({
        user_id: mongoUserId,
        name: sb.name,
        category: sb.category || "Other",
      });

      if (!exists) {
        await Budget.create({
          user_id: mongoUserId,
          name: sb.name,
          category: sb.category || "Other",
          limit_amount: sb.limit_amount,
          spent: sb.spent ?? 0,
        });
        summary.budgets.migrated++;
      } else {
        summary.budgets.skipped++;
      }
    }

    // 6. Migrate Goals
    const sqliteGoals = sqlite.prepare("SELECT * FROM goals").all();
    summary.goals.source = sqliteGoals.length;
    for (const sg of sqliteGoals) {
      const mongoUserId = userIdMap.get(sg.user_id);
      if (!mongoUserId) continue;

      const exists = await Goal.findOne({
        user_id: mongoUserId,
        name: sg.name,
      });

      if (!exists) {
        await Goal.create({
          user_id: mongoUserId,
          name: sg.name,
          target: sg.target,
          saved: sg.saved ?? 0,
          deadline: sg.deadline || "",
          color: sg.color || "#10d990",
          category: sg.category || "Savings",
        });
        summary.goals.migrated++;
      } else {
        summary.goals.skipped++;
      }
    }

    // 7. Migrate Split Groups
    const sqliteGroups = sqlite.prepare("SELECT * FROM split_groups").all();
    summary.splitGroups.source = sqliteGroups.length;
    const groupIdMap = new Map(); // sqliteGroupId -> mongoObjectId

    for (const sgrp of sqliteGroups) {
      const mongoUserId = userIdMap.get(sgrp.user_id);
      if (!mongoUserId) continue;

      let grp = await SplitGroup.findOne({
        user_id: mongoUserId,
        name: sgrp.name,
      });

      if (!grp) {
        grp = await SplitGroup.create({
          user_id: mongoUserId,
          name: sgrp.name,
          created_at: sgrp.created_at ? new Date(sgrp.created_at) : new Date(),
        });
        summary.splitGroups.migrated++;
      } else {
        summary.splitGroups.skipped++;
      }
      groupIdMap.set(sgrp.id, grp._id);
    }

    // 8. Migrate Group Members
    const sqliteMembers = sqlite.prepare("SELECT * FROM group_members").all();
    summary.groupMembers.source = sqliteMembers.length;
    const memberIdMap = new Map(); // sqliteMemberId -> mongoObjectId

    for (const smem of sqliteMembers) {
      const mongoUserId = userIdMap.get(smem.user_id);
      const mongoGroupId = groupIdMap.get(smem.group_id);
      if (!mongoUserId || !mongoGroupId) continue;

      let mem = await GroupMember.findOne({
        user_id: mongoUserId,
        group_id: mongoGroupId,
        name: smem.name,
      });

      if (!mem) {
        mem = await GroupMember.create({
          user_id: mongoUserId,
          group_id: mongoGroupId,
          name: smem.name,
          avatar_color: smem.avatar_color || "#ff5226",
          created_at: smem.created_at ? new Date(smem.created_at) : new Date(),
        });
        summary.groupMembers.migrated++;
      } else {
        summary.groupMembers.skipped++;
      }
      memberIdMap.set(smem.id, mem._id);
    }

    // 9. Migrate Group Expenses
    const sqliteGroupExpenses = sqlite.prepare("SELECT * FROM group_expenses").all();
    summary.groupExpenses.source = sqliteGroupExpenses.length;

    for (const sge of sqliteGroupExpenses) {
      const mongoUserId = userIdMap.get(sge.user_id);
      const mongoGroupId = groupIdMap.get(sge.group_id);
      const mongoPayerId = memberIdMap.get(sge.paid_by_member_id);
      if (!mongoUserId || !mongoGroupId || !mongoPayerId) continue;

      let rawSplitMemberIds = [];
      try {
        rawSplitMemberIds = JSON.parse(sge.split_member_ids || "[]");
      } catch {
        rawSplitMemberIds = [];
      }
      const mongoSplitMemberIds = rawSplitMemberIds
        .map((id) => memberIdMap.get(id))
        .filter(Boolean)
        .map((id) => id.toString());

      let splitShares = null;
      if (sge.split_shares) {
        try {
          const parsed = JSON.parse(sge.split_shares);
          if (parsed && typeof parsed === "object") {
            splitShares = {};
            for (const [k, v] of Object.entries(parsed)) {
              const mappedMemberId = memberIdMap.get(Number(k)) || memberIdMap.get(k);
              if (mappedMemberId) {
                splitShares[mappedMemberId.toString()] = v;
              }
            }
          }
        } catch {
          splitShares = null;
        }
      }

      const exists = await GroupExpense.findOne({
        user_id: mongoUserId,
        group_id: mongoGroupId,
        title: sge.title,
        amount: sge.amount,
        date: sge.date,
      });

      if (!exists) {
        await GroupExpense.create({
          user_id: mongoUserId,
          group_id: mongoGroupId,
          title: sge.title,
          amount: sge.amount,
          paid_by_member_id: mongoPayerId,
          split_member_ids: mongoSplitMemberIds,
          split_shares: splitShares,
          category: sge.category || "Shared",
          date: sge.date,
          is_settlement: Boolean(sge.is_settlement),
          created_at: sge.created_at ? new Date(sge.created_at) : new Date(),
        });
        summary.groupExpenses.migrated++;
      } else {
        summary.groupExpenses.skipped++;
      }
    }

    // 10. Migrate Financial Health History
    try {
      const sqliteHealth = sqlite.prepare("SELECT * FROM financial_health_history").all();
      summary.financialHealth.source = sqliteHealth.length;
      for (const sh of sqliteHealth) {
        const mongoUserId = userIdMap.get(sh.user_id);
        if (!mongoUserId) continue;

        await FinancialHealthHistory.findOneAndUpdate(
          { user_id: mongoUserId, month: sh.month },
          {
            score: sh.score,
            savings_score: sh.savings_score,
            cash_flow_score: sh.cash_flow_score,
            budget_score: sh.budget_score,
            discipline_score: sh.discipline_score,
            monthly_income: sh.monthly_income ?? 0,
            monthly_expenses: sh.monthly_expenses ?? 0,
            savings_rate: sh.savings_rate,
            created_at: sh.created_at ? new Date(sh.created_at) : new Date(),
            updated_at: sh.updated_at ? new Date(sh.updated_at) : new Date(),
          },
          { upsert: true, new: true }
        );
        summary.financialHealth.migrated++;
      }
    } catch (e) {
      console.log("Financial health history table note:", e.message);
    }

    sqlite.close();
    console.log("Migration completed successfully.");
    console.log("Migration Summary:", JSON.stringify(summary, null, 2));

    return { success: true, summary };
  } catch (error) {
    console.error("Migration error:", error);
    summary.errors.push(error.message);
    sqlite.close();
    throw error;
  } finally {
    await mongoose.connection.close();
  }
}

if (require.main === module) {
  runMigration()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}

module.exports = { runMigration };
