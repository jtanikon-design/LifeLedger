const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");
const crypto = require("crypto");

const User = require("../models/User");
const Preferences = require("../models/Preferences");
const Transaction = require("../models/Transaction");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const SplitGroup = require("../models/SplitGroup");
const GroupMember = require("../models/GroupMember");
const GroupExpense = require("../models/GroupExpense");
const FinancialHealthHistory = require("../models/FinancialHealthHistory");
const authenticateToken = require("../middleware/auth");

const router = express.Router();
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again after 15 minutes.",
  },
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts. Please try again after one hour.",
  },
});

function createToken(user) {
  return jwt.sign(
    { id: user.id || user._id.toString(), email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// REGISTER
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { name, email, password, lifestyleMode = "individual" } = req.body || {};
    const allowedLifestyleModes = ["individual", "student", "family", "bachelorette"];
    const cleanLifestyleMode =
      typeof lifestyleMode === "string" && allowedLifestyleModes.includes(lifestyleMode)
        ? lifestyleMode
        : "individual";

    if (
      typeof name !== "string" ||
      typeof email !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid registration details",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (
      !cleanName ||
      cleanName.length > 100 ||
      !emailRegex.test(cleanEmail) ||
      cleanEmail.length > 254
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid name and email",
      });
    }

    if (password.length < 8 || password.length > 72) {
      return res.status(400).json({
        success: false,
        message: "Password must contain between 8 and 72 characters",
      });
    }

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const newUser = await User.create({
      name: cleanName,
      email: cleanEmail,
      password_hash: passwordHash,
    });

    await Preferences.create({
      user_id: newUser._id,
      lifestyle_mode: cleanLifestyleMode,
    });

    const user = {
      id: newUser._id.toString(),
      name: newUser.name,
      email: newUser.email,
    };

    const token = createToken(user);

    return res.status(201).json({
      success: true,
      message: "Account created successfully",
      user,
      token,
      lifestyleMode: cleanLifestyleMode,
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }
    console.error("Registration error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to create account",
    });
  }
});

// LOGIN
router.post("/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password ||
      password.length > 72
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email and password",
      });
    }

    const cleanEmail = email.trim().toLowerCase();
    const userRecord = await User.findOne({ email: cleanEmail });

    if (!userRecord) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(password, userRecord.password_hash);
    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const user = {
      id: userRecord._id.toString(),
      name: userRecord.name,
      email: userRecord.email,
    };

    const token = createToken(user);

    return res.json({
      success: true,
      message: "Login successful",
      user,
      token,
    });
  } catch (error) {
    console.error("Login error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to log in",
    });
  }
});

// DEMO SESSION
function formatIsoOffset(monthsAgo, dayOfMonth) {
  const now = new Date();
  const target = new Date(now.getFullYear(), now.getMonth() - monthsAgo, 1);
  const maxDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  const safeDay = Math.min(
    Math.max(1, dayOfMonth),
    monthsAgo === 0 ? Math.min(now.getDate(), maxDay) : maxDay
  );
  const d = new Date(target.getFullYear(), target.getMonth(), safeDay);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function supportsMongoTransactions() {
  const topologyType = User.db?.client?.topology?.description?.type;
  return (
    topologyType === "ReplicaSetWithPrimary" ||
    topologyType === "Sharded" ||
    topologyType === "LoadBalanced"
  );
}

function isUnsupportedTransactionError(error) {
  const msg = String(error?.message || "") + " " + String(error?.cause?.message || "");
  return (
    error?.code === 20 ||
    /replica set|transaction numbers|retryable writes/i.test(msg)
  );
}

async function seedDemoWorkspace(uid, requestedMode, opts = {}) {
  await SplitGroup.deleteMany({ user_id: uid }, opts);
  await GroupMember.deleteMany({ user_id: uid }, opts);
  await GroupExpense.deleteMany({ user_id: uid }, opts);
  await Transaction.deleteMany({ user_id: uid }, opts);
  await Budget.deleteMany({ user_id: uid }, opts);
  await Goal.deleteMany({ user_id: uid }, opts);
  await FinancialHealthHistory.deleteMany({ user_id: uid }, opts);

  const defaultGroup = await SplitGroup.create([{ user_id: uid, name: "General" }], opts);
  const groupId = defaultGroup[0]._id;

  const { classifyUserProfile } = require("../ml/personaModel");
  const demoCurated = classifyUserProfile(
    {
      incomeSource: "salary",
      moneyCircle: "solo",
      primaryGoal: "build_wealth",
      splitFrequency: "sometimes",
      guardrailStyle: "category_caps",
    },
    { txCount: 55, avgExpense: 220, splitExpenseCount: 4 }
  );

  await Preferences.findOneAndUpdate(
    { user_id: uid },
    {
      currency: "USD",
      theme: "dark",
      lifestyle_mode: requestedMode,
      notifications: true,
      budget_alerts: true,
      goal_alerts: true,
      weekly_report: false,
      curated_profile: demoCurated,
      survey_completed: true,
    },
    { upsert: true, new: true, ...opts }
  );

  const txDocs = [];
  for (let m = 5; m >= 0; m--) {
    const salaryJitter = m % 2 === 0 ? 150 : 0;
    txDocs.push(
      { title: "Tech Corp Salary", amount: 5400 + salaryJitter, type: "income", category: "Salary", date: formatIsoOffset(m, 1), user_id: uid },
      { title: "City Loft Rent", amount: 1650, type: "expense", category: "Bills & Utilities", date: formatIsoOffset(m, 2), user_id: uid },
      { title: "Whole Foods Market", amount: 310 + m * 14, type: "expense", category: "Food & Dining", date: formatIsoOffset(m, 5), user_id: uid },
      { title: "Metro Transit & Rides", amount: 118 + (m % 3) * 18, type: "expense", category: "Transport", date: formatIsoOffset(m, 8), user_id: uid },
      { title: "Cloud & Fiber Internet", amount: m >= 3 ? 84 : 96, type: "expense", category: "Bills & Utilities", date: formatIsoOffset(m, 10), user_id: uid },
      { title: "Artisan Coffee & Bistro", amount: 86 + (m % 2) * 24, type: "expense", category: "Food & Dining", date: formatIsoOffset(m, 14), user_id: uid },
      { title: "Uniqlo & Tech Accessories", amount: 195 + (5 - m) * 20, type: "expense", category: "Shopping", date: formatIsoOffset(m, 18), user_id: uid },
      { title: "Concert & Streaming Pass", amount: m >= 2 ? 95 : 114, type: "expense", category: "Entertainment", date: formatIsoOffset(m, 21), user_id: uid },
      { title: "Fitness Studio Membership", amount: 68, type: "expense", category: "Health", date: formatIsoOffset(m, 24), user_id: uid }
    );
    if (m % 2 === 0) {
      txDocs.push({ title: "Freelance UI Audit", amount: 820, type: "income", category: "Freelance", date: formatIsoOffset(m, 12), user_id: uid });
    }
  }

  const today = new Date();
  const recentOffset = (daysAgo) => {
    const d = new Date(today);
    d.setDate(today.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate()
    ).padStart(2, "0")}`;
  };

  txDocs.push(
    { title: "Dividend Payout", amount: 340, type: "income", category: "Investments", date: recentOffset(0), user_id: uid },
    { title: "Blue Bottle Coffee", amount: 18.5, type: "expense", category: "Food & Dining", date: recentOffset(0), user_id: uid },
    { title: "Trader Joe's Groceries", amount: 142.4, type: "expense", category: "Food & Dining", date: recentOffset(1), user_id: uid },
    { title: "Uber Airport Express", amount: 54.0, type: "expense", category: "Transport", date: recentOffset(2), user_id: uid },
    { title: "Design SaaS Subscription", amount: 39.0, type: "expense", category: "Bills & Utilities", date: recentOffset(3), user_id: uid }
  );

  await Transaction.insertMany(txDocs, opts);

  await Budget.insertMany([
    { name: "Food & Dining", category: "Food & Dining", limit_amount: 650, spent: 0, user_id: uid },
    { name: "Bills & Housing", category: "Bills & Utilities", limit_amount: 1900, spent: 0, user_id: uid },
    { name: "Shopping & Gear", category: "Shopping", limit_amount: 400, spent: 0, user_id: uid },
    { name: "Transport & Rides", category: "Transport", limit_amount: 250, spent: 0, user_id: uid },
    { name: "Entertainment", category: "Entertainment", limit_amount: 220, spent: 0, user_id: uid },
  ], opts);

  await Goal.insertMany([
    { name: "Emergency Reserve", target: 15000, saved: 11400, deadline: "2027-06-01", color: "#10d990", category: "Emergency", user_id: uid },
    { name: "Japan Autumn Trip", target: 4500, saved: 3150, deadline: "2027-10-15", color: "#ff5226", category: "Travel", user_id: uid },
    { name: "Mac Studio Upgrade", target: 2800, saved: 1960, deadline: "2027-03-01", color: "#9b6dff", category: "Equipment", user_id: uid },
    { name: "Index Fund Milestone", target: 25000, saved: 16250, deadline: "2028-01-01", color: "#facc15", category: "Investment", user_id: uid },
  ], opts);

  const mAlex = await GroupMember.create([{ user_id: uid, group_id: groupId, name: "Alex (You)", avatar_color: "#ff5226" }], opts);
  const mPriya = await GroupMember.create([{ user_id: uid, group_id: groupId, name: "Priya", avatar_color: "#10d990" }], opts);
  const mMaya = await GroupMember.create([{ user_id: uid, group_id: groupId, name: "Maya", avatar_color: "#9b6dff" }], opts);
  const mJordan = await GroupMember.create([{ user_id: uid, group_id: groupId, name: "Jordan", avatar_color: "#facc15" }], opts);

  const alexId = mAlex[0]._id;
  const priyaId = mPriya[0]._id;
  const mayaId = mMaya[0]._id;
  const jordanId = mJordan[0]._id;

  const allFour = [alexId.toString(), priyaId.toString(), mayaId.toString(), jordanId.toString()];
  const threeFriends = [alexId.toString(), priyaId.toString(), mayaId.toString()];

  await GroupExpense.insertMany([
    { user_id: uid, group_id: groupId, title: "Boutique Villa Stay (2 Nights)", amount: 880, paid_by_member_id: alexId, split_member_ids: allFour, category: "Stay", date: recentOffset(3) },
    { user_id: uid, group_id: groupId, title: "Rooftop Celebration Dinner", amount: 312, paid_by_member_id: priyaId, split_member_ids: allFour, category: "Dining", date: recentOffset(2) },
    { user_id: uid, group_id: groupId, title: "Private Airport Sprinter Van", amount: 180, paid_by_member_id: mayaId, split_member_ids: threeFriends, category: "Transport", date: recentOffset(1) },
    { user_id: uid, group_id: groupId, title: "Brunch & Champagne Toast", amount: 148, paid_by_member_id: alexId, split_member_ids: allFour, category: "Dining", date: recentOffset(0) },
  ], opts);
}

router.post("/demo", async (req, res) => {
  let session = null;
  try {
    const allowedModes = ["individual", "student", "family", "bachelorette"];
    const requestedMode =
      typeof req.body?.lifestyleMode === "string" && allowedModes.includes(req.body.lifestyleMode)
        ? req.body.lifestyleMode
        : "individual";

    const demoEmail = "demo@lifeledger.app";
    let demoUser = await User.findOne({ email: demoEmail });

    if (!demoUser) {
      const randomPassword = crypto.randomBytes(24).toString("hex");
      const hash = await bcrypt.hash(randomPassword, 10);
      demoUser = await User.create({
        name: "Alex Rivera",
        email: demoEmail,
        password_hash: hash,
      });
    }

    const uid = demoUser._id;

    if (supportsMongoTransactions()) {
      try {
        session = await User.startSession();
        session.startTransaction();
        await seedDemoWorkspace(uid, requestedMode, { session });
        await session.commitTransaction();
        await session.endSession();
        session = null;
      } catch (txError) {
        if (session) {
          try {
            await session.abortTransaction();
          } catch {
            // ignore abort error
          }
          try {
            await session.endSession();
          } catch {
            // ignore endSession error
          }
          session = null;
        }
        if (isUnsupportedTransactionError(txError)) {
          await seedDemoWorkspace(uid, requestedMode, {});
        } else {
          throw txError;
        }
      }
    } else {
      await seedDemoWorkspace(uid, requestedMode, {});
    }

    const userObj = {
      id: demoUser._id.toString(),
      name: demoUser.name,
      email: demoUser.email,
    };
    const token = createToken(userObj);

    return res.json({
      success: true,
      message: "Live demo workspace ready!",
      user: userObj,
      token,
      lifestyleMode: requestedMode,
    });
  } catch (error) {
    if (session) {
      try {
        await session.abortTransaction();
        await session.endSession();
      } catch {
        // ignore abort error if session ended
      }
    }
    console.error("Demo login error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to launch demo workspace.",
    });
  }
});

// VERIFY CURRENT SESSION
router.get("/me", authenticateToken, async (req, res) => {
  try {
    const userRecord = await User.findById(req.user.id).select("name email");
    if (!userRecord) {
      return res.status(401).json({
        success: false,
        message: "User account no longer exists",
      });
    }

    const user = {
      id: userRecord._id.toString(),
      name: userRecord.name,
      email: userRecord.email,
    };

    return res.json({
      success: true,
      user,
    });
  } catch (error) {
    console.error("Session verification error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to verify session",
    });
  }
});

module.exports = router;
