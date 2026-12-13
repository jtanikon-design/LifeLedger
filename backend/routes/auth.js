
const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const db = require("../database");
const authenticateToken = require("../middleware/auth");

const router = express.Router();

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// LOGIN RATE LIMITER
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

// REGISTRATION RATE LIMITER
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
    { id: user.id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );
}

// REGISTER
router.post("/register", registerLimiter, async (req, res) => {
  try {
    const { name, email, password, lifestyleMode = "individual" } = req.body || {};
    const allowedLifestyleModes = [
      "individual",
      "student",
      "family",
      "bachelorette",
    ];
    const cleanLifestyleMode =
      typeof lifestyleMode === "string" &&
      allowedLifestyleModes.includes(lifestyleMode)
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

    const existingUser = db.prepare(
      "SELECT id FROM users WHERE email = ?"
    ).get(cleanEmail);

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const createUserWithPreferences = db.transaction(() => {
      const result = db.prepare(`
        INSERT INTO users (name, email, password_hash)
        VALUES (?, ?, ?)
      `).run(cleanName, cleanEmail, passwordHash);

      const newUserId = Number(result.lastInsertRowid);

      db.prepare(`
        INSERT INTO preferences (lifestyle_mode, user_id)
        VALUES (?, ?)
      `).run(cleanLifestyleMode, newUserId);

      return newUserId;
    });

    const userId = createUserWithPreferences();

    const user = {
      id: userId,
      name: cleanName,
      email: cleanEmail,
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
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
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

// LOGIN - PROTECTED BY RATE LIMITER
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

    const userRecord = db.prepare(
      "SELECT * FROM users WHERE email = ?"
    ).get(cleanEmail);

    if (!userRecord) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const passwordMatches = await bcrypt.compare(
      password,
      userRecord.password_hash
    );

    if (!passwordMatches) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const user = {
      id: userRecord.id,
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

// 1-CLICK LIVE DEMO SESSION (Seeds realistic 6-month portfolio for instant exploration)
const demoLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many demo requests. Please wait a few minutes.",
  },
});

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

router.post("/demo", demoLimiter, async (req, res) => {
  try {
    const crypto = require("crypto");
    const allowedModes = ["individual", "student", "family", "bachelorette"];
    const requestedMode =
      typeof req.body?.lifestyleMode === "string" &&
      allowedModes.includes(req.body.lifestyleMode)
        ? req.body.lifestyleMode
        : "individual";

    const demoEmail = "demo@lifeledger.app";
    let demoUser = db
      .prepare("SELECT id, name, email FROM users WHERE email = ?")
      .get(demoEmail);

    if (!demoUser) {
      const randomPassword = crypto.randomBytes(24).toString("hex");
      const hash = await bcrypt.hash(randomPassword, 10);
      const inserted = db
        .prepare("INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)")
        .run("Alex Rivera", demoEmail, hash);
      demoUser = {
        id: Number(inserted.lastInsertRowid),
        name: "Alex Rivera",
        email: demoEmail,
      };
    }

    const seedDemoWorkspace = db.transaction(() => {
      const uid = demoUser.id;

      // Clear previous demo rows so every demo visit feels fresh and crisp
      db.prepare("DELETE FROM transactions WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM budgets WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM goals WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM group_expenses WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM group_members WHERE user_id = ?").run(uid);
      db.prepare("DELETE FROM financial_health_history WHERE user_id = ?").run(uid);

      // Upsert demo preferences (USD + ML curated profile ready immediately)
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

      const existingPref = db
        .prepare("SELECT id FROM preferences WHERE user_id = ?")
        .get(uid);
      if (existingPref) {
        db.prepare(
          `UPDATE preferences
           SET currency = 'USD', theme = 'dark', lifestyle_mode = ?,
               notifications = 1, budget_alerts = 1, goal_alerts = 1, weekly_report = 0,
               curated_profile = ?, survey_completed = 1
           WHERE user_id = ?`
        ).run(requestedMode, JSON.stringify(demoCurated), uid);
      } else {
        db.prepare(
          `INSERT INTO preferences
           (currency, theme, lifestyle_mode, notifications, budget_alerts, goal_alerts, weekly_report, curated_profile, survey_completed, user_id)
           VALUES ('USD', 'dark', ?, 1, 1, 1, 0, ?, 1, ?)`
        ).run(requestedMode, JSON.stringify(demoCurated), uid);
      }

      // Seed 6 months of realistic transactions
      const insertTx = db.prepare(`
        INSERT INTO transactions (title, amount, type, category, date, user_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `);

      for (let m = 5; m >= 0; m--) {
        const salaryJitter = m % 2 === 0 ? 150 : 0;
        insertTx.run("Tech Corp Salary", 5400 + salaryJitter, "income", "Salary", formatIsoOffset(m, 1), uid);
        if (m % 2 === 0) {
          insertTx.run("Freelance UI Audit", 820, "income", "Freelance", formatIsoOffset(m, 12), uid);
        }
        insertTx.run("City Loft Rent", 1650, "expense", "Bills & Utilities", formatIsoOffset(m, 2), uid);
        insertTx.run("Whole Foods Market", 310 + m * 14, "expense", "Food & Dining", formatIsoOffset(m, 5), uid);
        insertTx.run("Metro Transit & Rides", 118 + (m % 3) * 18, "expense", "Transport", formatIsoOffset(m, 8), uid);
        insertTx.run("Cloud & Fiber Internet", m >= 3 ? 84 : 96, "expense", "Bills & Utilities", formatIsoOffset(m, 10), uid);
        insertTx.run("Artisan Coffee & Bistro", 86 + (m % 2) * 24, "expense", "Food & Dining", formatIsoOffset(m, 14), uid);
        insertTx.run("Uniqlo & Tech Accessories", 195 + (5 - m) * 20, "expense", "Shopping", formatIsoOffset(m, 18), uid);
        insertTx.run("Concert & Streaming Pass", m >= 2 ? 95 : 114, "expense", "Entertainment", formatIsoOffset(m, 21), uid);
        insertTx.run("Fitness Studio Membership", 68, "expense", "Health", formatIsoOffset(m, 24), uid);
      }

      // Add extra crisp recent-week entries for this month's charts & grouped feed
      const today = new Date();
      const recentOffset = (daysAgo) => {
        const d = new Date(today);
        d.setDate(today.getDate() - daysAgo);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
          d.getDate()
        ).padStart(2, "0")}`;
      };

      insertTx.run("Dividend Payout", 340, "income", "Investments", recentOffset(0), uid);
      insertTx.run("Blue Bottle Coffee", 18.5, "expense", "Food & Dining", recentOffset(0), uid);
      insertTx.run("Trader Joe's Groceries", 142.4, "expense", "Food & Dining", recentOffset(1), uid);
      insertTx.run("Uber Airport Express", 54.0, "expense", "Transport", recentOffset(2), uid);
      insertTx.run("Design SaaS Subscription", 39.0, "expense", "Bills & Utilities", recentOffset(3), uid);

      // Seed monthly budgets
      const insertBudget = db.prepare(`
        INSERT INTO budgets (name, category, limit_amount, spent, user_id)
        VALUES (?, ?, ?, 0, ?)
      `);
      insertBudget.run("Food & Dining", "Food & Dining", 650, uid);
      insertBudget.run("Bills & Housing", "Bills & Utilities", 1900, uid);
      insertBudget.run("Shopping & Gear", "Shopping", 400, uid);
      insertBudget.run("Transport & Rides", "Transport", 250, uid);
      insertBudget.run("Entertainment", "Entertainment", 220, uid);

      // Seed savings goals
      const insertGoal = db.prepare(`
        INSERT INTO goals (name, target, saved, deadline, color, category, user_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      insertGoal.run("Emergency Reserve", 15000, 11400, "2027-06-01", "#10d990", "Emergency", uid);
      insertGoal.run("Japan Autumn Trip", 4500, 3150, "2027-10-15", "#ff5226", "Travel", uid);
      insertGoal.run("Mac Studio Upgrade", 2800, 1960, "2027-03-01", "#9b6dff", "Equipment", uid);
      insertGoal.run("Index Fund Milestone", 25000, 16250, "2028-01-01", "#facc15", "Investment", uid);

      // Seed Shared Group Splits (for instant Debt Simplification showcase!)
      const insertMember = db.prepare(`
        INSERT INTO group_members (user_id, name, avatar_color)
        VALUES (?, ?, ?)
      `);
      const mAlex = Number(insertMember.run(uid, "Alex (You)", "#ff5226").lastInsertRowid);
      const mPriya = Number(insertMember.run(uid, "Priya", "#10d990").lastInsertRowid);
      const mMaya = Number(insertMember.run(uid, "Maya", "#9b6dff").lastInsertRowid);
      const mJordan = Number(insertMember.run(uid, "Jordan", "#facc15").lastInsertRowid);

      const allFour = JSON.stringify([mAlex, mPriya, mMaya, mJordan]);
      const threeFriends = JSON.stringify([mAlex, mPriya, mMaya]);

      const insertGroupExp = db.prepare(`
        INSERT INTO group_expenses
        (user_id, title, amount, paid_by_member_id, split_member_ids, category, date, is_settlement)
        VALUES (?, ?, ?, ?, ?, ?, ?, 0)
      `);
      insertGroupExp.run(uid, "Boutique Villa Stay (2 Nights)", 880, mAlex, allFour, "Stay", recentOffset(3));
      insertGroupExp.run(uid, "Rooftop Celebration Dinner", 312, mPriya, allFour, "Dining", recentOffset(2));
      insertGroupExp.run(uid, "Private Airport Sprinter Van", 180, mMaya, threeFriends, "Transport", recentOffset(1));
      insertGroupExp.run(uid, "Brunch & Champagne Toast", 148, mAlex, allFour, "Dining", recentOffset(0));
    });

    seedDemoWorkspace();

    const token = createToken(demoUser);
    return res.json({
      success: true,
      message: "Live demo workspace ready!",
      user: demoUser,
      token,
      lifestyleMode: requestedMode,
    });
  } catch (error) {
    console.error("Demo login error:", error);
    return res.status(500).json({
      success: false,
      message: "Unable to launch demo workspace.",
    });
  }
});

// VERIFY CURRENT SESSION
router.get("/me", authenticateToken, (req, res) => {
  try {
    const user = db.prepare(`
      SELECT id, name, email
      FROM users
      WHERE id = ?
    `).get(req.user.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "User account no longer exists",
      });
    }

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
