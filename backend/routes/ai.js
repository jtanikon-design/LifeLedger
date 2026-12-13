const express = require("express");
const rateLimit = require("express-rate-limit");
const db = require("../database");
const authenticateToken = require("../middleware/auth");
const {
  detectRecurringBills,
  detectBehavioralTriggers,
} = require("../ml/intelligenceEngine");

const router = express.Router();

const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
]);

const aiScanLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI requests. Please wait a few minutes.",
  },
});

router.use(authenticateToken);

async function createGeminiClient() {
  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.API_KEY ||
    ""
  ).trim();

  if (!apiKey) {
    const err = new Error(
      "Add GEMINI_API_KEY in Settings > Secrets to enable AI Coach, Smart Entry, and Receipt Scanning."
    );
    err.status = 503;
    err.isMissingKey = true;
    throw err;
  }

  const { GoogleGenAI, Type } = await import("@google/genai");
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });

  return { ai, Type };
}

function handleGeminiError(error, res, fallbackMessage) {
  const status = Number(error?.status) || 500;
  if (error?.isMissingKey || status === 503) {
    return res.status(503).json({
      success: false,
      code: "MISSING_API_KEY",
      message: error.message,
    });
  }

  console.error("Gemini API route error:", error);

  if (status === 400 || status === 403) {
    return res.status(status).json({
      success: false,
      message:
        "Gemini API key was rejected. Please check your key in Settings > Secrets.",
    });
  }
  if (status === 429) {
    return res.status(429).json({
      success: false,
      message: "AI rate limit reached. Please try again in a moment.",
    });
  }
  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
}

function buildUserFinancialContext(userId) {
  const userRow = db
    .prepare("SELECT name FROM users WHERE id = ?")
    .get(userId);
  const prefRow = db
    .prepare(
      `SELECT currency, lifestyle_mode, curated_profile
       FROM preferences
       WHERE user_id = ?`
    )
    .get(userId);

  const transactions = db
    .prepare(
      `SELECT id, title, amount, type, category, date
       FROM transactions
       WHERE user_id = ?
       ORDER BY date DESC, id DESC`
    )
    .all(userId);

  const budgets = db
    .prepare(
      `SELECT id, name, category, limit_amount AS "limit"
       FROM budgets
       WHERE user_id = ?`
    )
    .all(userId);

  const goals = db
    .prepare(
      `SELECT id, name, target, saved, deadline, category
       FROM goals
       WHERE user_id = ?`
    )
    .all(userId);

  const groupExpenses = db
    .prepare(
      `SELECT title, amount, category, date
       FROM group_expenses
       WHERE user_id = ? AND is_settlement = 0`
    )
    .all(userId);

  const currency = prefRow?.currency || "USD";
  let curatedProfile = null;
  if (prefRow?.curated_profile) {
    try {
      curatedProfile = JSON.parse(prefRow.curated_profile);
    } catch {
      curatedProfile = null;
    }
  }

  const now = new Date();
  const ymPrefix = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    "0"
  )}`;

  let totalIncome = 0;
  let totalExpenses = 0;
  let monthIncome = 0;
  let monthExpenses = 0;
  const monthCategoryTotals = {};

  for (const tx of transactions) {
    const amt = Number(tx.amount) || 0;
    const isIncome = String(tx.type || "").toLowerCase() === "income";
    const isThisMonth = String(tx.date || "").startsWith(ymPrefix);

    if (isIncome) {
      totalIncome += amt;
      if (isThisMonth) monthIncome += amt;
    } else {
      totalExpenses += amt;
      if (isThisMonth) {
        monthExpenses += amt;
        const cat = tx.category || "Other";
        monthCategoryTotals[cat] = (monthCategoryTotals[cat] || 0) + amt;
      }
    }
  }

  const balance = Number((totalIncome - totalExpenses).toFixed(2));
  const netMonth = Number((monthIncome - monthExpenses).toFixed(2));
  const savingsRatePct =
    monthIncome > 0 ? Number(((netMonth / monthIncome) * 100).toFixed(1)) : 0;

  const budgetStatuses = budgets.map((b) => {
    const catKey = String(b.category || "").toLowerCase().trim();
    let spent = 0;
    if (catKey === "overall") {
      spent = monthExpenses;
    } else {
      for (const [k, v] of Object.entries(monthCategoryTotals)) {
        if (k.toLowerCase().trim() === catKey) spent += v;
      }
    }
    const limit = Number(b.limit) || 0;
    const pct = limit > 0 ? Math.round((spent / limit) * 100) : 0;
    return {
      name: b.name,
      category: b.category,
      spent: Number(spent.toFixed(2)),
      limit,
      pctUsed: pct,
      status: pct > 100 ? "OVER_LIMIT" : pct >= 80 ? "NEAR_LIMIT" : "OK",
    };
  });

  const topCategories = Object.entries(monthCategoryTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([category, amount]) => ({
      category,
      amount: Number(amount.toFixed(2)),
    }));

  const recurring = detectRecurringBills(transactions);
  const behavior = detectBehavioralTriggers(transactions);

  const recentTx = transactions.slice(0, 12).map((t) => ({
    title: t.title,
    amount: t.amount,
    type: t.type,
    category: t.category,
    date: t.date,
  }));

  const goalsSummary = goals.map((g) => ({
    name: g.name,
    saved: g.saved,
    target: g.target,
    pct: g.target > 0 ? Math.round((g.saved / g.target) * 100) : 0,
    deadline: g.deadline,
  }));

  return {
    userName: userRow?.name || "User",
    currency,
    archetype: curatedProfile?.archetypeName || prefRow?.lifestyle_mode || "Individual",
    currentDate: now.toISOString().slice(0, 10),
    netBalance: balance,
    thisMonth: {
      income: Number(monthIncome.toFixed(2)),
      expenses: Number(monthExpenses.toFixed(2)),
      netCashFlow: netMonth,
      savingsRatePct,
    },
    topExpenseCategoriesThisMonth: topCategories,
    budgets: budgetStatuses,
    goals: goalsSummary,
    recurringBills: {
      monthlyTotal: recurring.totalMonthlyRecurring,
      annualTotal: recurring.totalAnnualRecurring,
      priceHikeCount: recurring.priceHikeCount,
      detected: recurring.recurringBills.slice(0, 8).map((r) => ({
        merchant: r.merchant,
        cadence: r.cadence,
        latestAmount: r.latestAmount,
        earliestAmount: r.earliestAmount,
        priceChangePct: r.priceChangePct,
        hasPriceHike: r.hasPriceHike,
        nextExpectedDate: r.nextExpectedDate,
      })),
    },
    behavioralTriggers: behavior.triggers.map((t) => ({
      label: t.label,
      metric: t.metric,
      severity: t.severity,
      insight: t.insight,
    })),
    groupSplitsCount: groupExpenses.length,
    groupSplitsTotal: Number(
      groupExpenses.reduce((s, g) => s + (Number(g.amount) || 0), 0).toFixed(2)
    ),
    recentTransactions: recentTx,
  };
}

// POST /api/ai/scan-receipt
// Uses Gemini Vision (@google/genai) server-side to extract structured transaction data from a receipt photo
router.post("/scan-receipt", aiScanLimiter, async (req, res) => {
  try {
    const { imageBase64, mimeType, categories } = req.body || {};

    if (typeof imageBase64 !== "string" || !imageBase64.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please upload a valid receipt image.",
      });
    }

    const normalizedMime = String(mimeType || "image/jpeg")
      .trim()
      .toLowerCase();
    const safeMime =
      normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;

    if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported image format. Please use PNG, JPG, or WEBP.",
      });
    }

    const cleanedBase64 = imageBase64
      .replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/, "")
      .trim();
    if (cleanedBase64.length > 7_500_000) {
      return res.status(413).json({
        success: false,
        message: "Receipt image is too large. Please upload an image under 5 MB.",
      });
    }

    const allowedCategories = Array.isArray(categories)
      ? categories
          .filter((c) => typeof c === "string" && c.trim().length > 0)
          .slice(0, 20)
          .map((c) => c.trim())
      : [
          "Food & Dining",
          "Groceries",
          "Transport",
          "Shopping",
          "Bills & Utilities",
          "Entertainment",
          "Health",
          "Other",
        ];

    const todayIso = new Date().toISOString().slice(0, 10);
    const { ai, Type } = await createGeminiClient();

    const promptText = `Analyze this receipt or bill image and extract the transaction details for a personal finance tracker.
Choose the single best matching category strictly from this list: ${allowedCategories.join(", ")}.
If the date is missing or unreadable on the receipt, use "${todayIso}".
Return the final grand total paid (after tax/tip) as a positive number.
Keep the title short and readable (e.g., merchant name like "Starbucks Coffee" or "Whole Foods Market").`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanedBase64,
            },
          },
          { text: promptText },
        ],
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: {
              type: Type.STRING,
              description: "Merchant or short readable purchase title",
            },
            amount: {
              type: Type.NUMBER,
              description: "Final total amount paid as a positive number",
            },
            category: {
              type: Type.STRING,
              description: "Best matching category from the provided list",
            },
            date: {
              type: Type.STRING,
              description: "Transaction date in YYYY-MM-DD format",
            },
            type: {
              type: Type.STRING,
              description: "Either 'expense' or 'income'",
            },
            itemsSummary: {
              type: Type.STRING,
              description: "Short 1-line summary of detected items on receipt",
            },
          },
          required: ["title", "amount", "category", "date", "type"],
        },
      },
    });

    const rawText = (response.text || "").trim();
    if (!rawText) {
      return res.status(502).json({
        success: false,
        message: "Could not read receipt details from this image. Try a clearer photo.",
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        success: false,
        message: "AI returned an unreadable receipt response. Please try again.",
      });
    }

    const cleanAmount = Number(parsed.amount);
    const validDate =
      typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
        ? parsed.date
        : todayIso;
    const cleanType = parsed.type === "income" ? "income" : "expense";
    const matchedCategory =
      allowedCategories.find(
        (c) => c.toLowerCase() === String(parsed.category || "").toLowerCase()
      ) ||
      allowedCategories[0] ||
      "Other";

    return res.json({
      success: true,
      extracted: {
        title: String(parsed.title || "Scanned Receipt").trim().slice(0, 140),
        amount:
          Number.isFinite(cleanAmount) && cleanAmount > 0
            ? Number(cleanAmount.toFixed(2))
            : "",
        category: matchedCategory,
        date: validDate,
        type: cleanType,
        itemsSummary: String(parsed.itemsSummary || "").trim().slice(0, 220),
      },
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to scan receipt right now. Please try again."
    );
  }
});

// POST /api/ai/parse-text
// Parses natural-language expense notes or bank SMS alerts into structured transaction fields
router.post("/parse-text", aiScanLimiter, async (req, res) => {
  try {
    const { text, categories } = req.body || {};
    if (typeof text !== "string" || !text.trim() || text.trim().length > 500) {
      return res.status(400).json({
        success: false,
        message: "Please enter a short description or bank SMS (under 500 characters).",
      });
    }

    const allowedCategories = Array.isArray(categories)
      ? categories
          .filter((c) => typeof c === "string" && c.trim().length > 0)
          .slice(0, 20)
          .map((c) => c.trim())
      : [
          "Food & Dining",
          "Groceries",
          "Transport",
          "Shopping",
          "Bills & Utilities",
          "Entertainment",
          "Health",
          "Salary",
          "Freelance",
          "Other",
        ];

    const todayIso = new Date().toISOString().slice(0, 10);
    const { ai, Type } = await createGeminiClient();

    const prompt = `Extract a single personal finance transaction from this user message or bank/UPI alert:
"${text.trim()}"

Today's date is ${todayIso}. Resolve relative dates like "yesterday", "today", or "last Friday" into YYYY-MM-DD format.
Choose the single best category strictly from: ${allowedCategories.join(", ")}.
Set type to "income" if money was received/credited/earned/paid to the user; otherwise "expense".
Keep the title clean and concise (e.g., "Uber to Airport" or "Freelance Logo Payout").`;

    const response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            category: { type: Type.STRING },
            date: { type: Type.STRING },
            type: { type: Type.STRING },
            note: {
              type: Type.STRING,
              description: "Short confirmation summary of what was parsed",
            },
          },
          required: ["title", "amount", "category", "date", "type"],
        },
      },
    });

    const rawText = (response.text || "").trim();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.status(502).json({
        success: false,
        message: "Could not parse that sentence. Try including an amount and description.",
      });
    }

    const cleanAmount = Number(parsed.amount);
    const validDate =
      typeof parsed.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(parsed.date)
        ? parsed.date
        : todayIso;
    const cleanType = parsed.type === "income" ? "income" : "expense";
    const matchedCategory =
      allowedCategories.find(
        (c) => c.toLowerCase() === String(parsed.category || "").toLowerCase()
      ) ||
      allowedCategories[0] ||
      "Other";

    return res.json({
      success: true,
      extracted: {
        title: String(parsed.title || "Quick Entry").trim().slice(0, 140),
        amount:
          Number.isFinite(cleanAmount) && cleanAmount > 0
            ? Number(cleanAmount.toFixed(2))
            : "",
        category: matchedCategory,
        date: validDate,
        type: cleanType,
        note: String(parsed.note || `Parsed from "${text.trim().slice(0, 60)}"`).slice(0, 200),
      },
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to parse that text right now. Please try again."
    );
  }
});

// POST /api/ai/chat
// Multi-turn AI Financial Coach grounded in the user's real SQLite ledger, budgets, subscriptions & triggers
router.post("/chat", aiScanLimiter, async (req, res) => {
  try {
    const { message, history } = req.body || {};
    if (typeof message !== "string" || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({
        success: false,
        message: "Please enter a question under 1,500 characters.",
      });
    }

    const { ai } = await createGeminiClient();
    const context = buildUserFinancialContext(req.user.id);

    const systemInstruction = `You are LifeLedger AI Coach, a sharp, supportive personal financial diagnostician embedded inside the user's finance workspace.

Your job is to help the user immediately spot WHERE they have financial leaks, budget risks, subscription price creep, or behavioral triggers — and give clear, practical next steps grounded strictly in their real numbers below.

Rules:
- Always cite their actual numbers using their currency (${context.currency}) so every answer feels tailored, never generic.
- Keep responses concise, scannable, and direct (under 180 words unless they ask for a deep dive).
- Use short bullet points with bold key phrases when listing leaks or steps.
- If they have zero transactions or budgets in a relevant area, tell them plainly and suggest what to log first.
- Never invent transactions, merchants, or numbers not present in the snapshot below.

LIVE USER FINANCIAL SNAPSHOT (JSON):
${JSON.stringify(context)}`;

    const sanitizedHistory = Array.isArray(history)
      ? history
          .filter(
            (item) =>
              item &&
              (item.role === "user" || item.role === "model") &&
              typeof item.text === "string" &&
              item.text.trim().length > 0
          )
          .slice(-10)
          .map((item) => ({
            role: item.role,
            parts: [{ text: item.text.trim().slice(0, 1500) }],
          }))
      : [];

    const chat = ai.chats.create({
      model: "gemini-4-hydrogen",
      history: sanitizedHistory,
      config: {
        systemInstruction,
      },
    });

    const response = await chat.sendMessage({
      message: message.trim(),
    });

    const reply = (response.text || "").trim();
    if (!reply) {
      return res.status(502).json({
        success: false,
        message: "AI Coach returned an empty response. Please try asking again.",
      });
    }

    return res.json({
      success: true,
      reply,
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to reach AI Financial Coach right now. Please try again."
    );
  }
});

module.exports = router;
