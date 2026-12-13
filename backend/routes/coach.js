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

const ALLOWED_AUDIO_MIME_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/ogg",
  "audio/wav",
  "audio/mpeg",
  "audio/mp3",
  "audio/aac",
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

async function createGeminiClient(options = {}) {
  const apiKey = (
    process.env.GEMINI_API_KEY ||
    process.env.API_KEY ||
    ""
  ).trim();

  if (!apiKey) {
    const err = new Error(
      "AI features require a server API key to be configured."
    );
    err.status = 503;
    err.isMissingKey = true;
    throw err;
  }

  const { GoogleGenAI, Type, ThinkingLevel } = await import("@google/genai");
  const clientConfig = {
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  };
  if (options.apiVersion) {
    clientConfig.apiVersion = options.apiVersion;
  }

  const ai = new GoogleGenAI(clientConfig);
  return { ai, Type, ThinkingLevel };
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
        "AI API key was rejected. Please check your server configuration.",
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

// POST /api/coach/scan-receipt
// Extracts structured transaction data from an uploaded receipt photo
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

function normalizeAllowedCategories(categories) {
  return Array.isArray(categories)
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
}

async function extractTransactionFromText({ ai, Type, ThinkingLevel, text, allowedCategories }) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const prompt = `Extract a single personal finance transaction from this user message, voice transcript, or bank/UPI alert:
"${text.trim()}"

Today's date is ${todayIso}. Resolve relative dates like "yesterday", "today", or "last Friday" into YYYY-MM-DD format.
Choose the single best category strictly from: ${allowedCategories.join(", ")}.
Set type to "income" if money was received/credited/earned/paid to the user; otherwise "expense".
If no clear monetary amount is mentioned, set amount to 0.
Keep the title clean and concise (e.g., "Uber to Airport" or "Starbucks Coffee").`;

  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: prompt,
    config: {
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
  const parsed = JSON.parse(rawText);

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

  return {
    title: String(parsed.title || "Quick Entry").trim().slice(0, 140),
    amount:
      Number.isFinite(cleanAmount) && cleanAmount > 0
        ? Number(cleanAmount.toFixed(2))
        : "",
    category: matchedCategory,
    date: validDate,
    type: cleanType,
    note: String(parsed.note || `Parsed from "${text.trim().slice(0, 60)}"`).slice(0, 200),
  };
}

// POST /api/coach/parse-text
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

    const allowedCategories = normalizeAllowedCategories(categories);
    const { ai, Type, ThinkingLevel } = await createGeminiClient();

    let extracted;
    try {
      extracted = await extractTransactionFromText({
        ai,
        Type,
        ThinkingLevel,
        text,
        allowedCategories,
      });
    } catch {
      return res.status(502).json({
        success: false,
        message: "Could not parse that sentence. Try including an amount and description.",
      });
    }

    return res.json({
      success: true,
      extracted,
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to parse that text right now. Please try again."
    );
  }
});

// POST /api/coach/transcribe-voice
// Transcribes spoken audio and extracts structured transaction fields
router.post("/transcribe-voice", aiScanLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType, categories } = req.body || {};

    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      return res.status(400).json({
        success: false,
        message: "Please record a short voice note first.",
      });
    }

    const baseMime = String(mimeType || "audio/webm")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
      return res.status(400).json({
        success: false,
        message: "Unsupported audio format. Please try recording again.",
      });
    }

    const safeMime =
      baseMime === "audio/x-m4a" || baseMime === "audio/m4a"
        ? "audio/mp4"
        : baseMime;

    const cleanedBase64 = audioBase64
      .replace(/^data:audio\/[a-zA-Z0-9.+;= -]+;base64,/, "")
      .trim();

    if (cleanedBase64.length < 100) {
      return res.status(400).json({
        success: false,
        message: "Recording was too short. Hold and speak your transaction clearly.",
      });
    }

    if (cleanedBase64.length > 5_500_000) {
      return res.status(413).json({
        success: false,
        message: "Voice note is too long. Please keep recordings under 30 seconds.",
      });
    }

    const allowedCategories = normalizeAllowedCategories(categories);
    const { ai: transcribeAi } = await createGeminiClient({ apiVersion: "v1beta" });
    const { ai, Type, ThinkingLevel } = await createGeminiClient();

    const transcribeRes = await transcribeAi.models.generateContent({
      model: "gemini-3.5-transcribe",
      contents: {
        parts: [
          {
            inlineData: {
              mimeType: safeMime,
              data: cleanedBase64,
            },
          },
          {
            text: "Transcribe this spoken personal finance transaction accurately into plain text. Preserve all numbers, currency words, merchant names, and dates. Output only the transcript text.",
          },
        ],
      },
    });

    const transcript = String(transcribeRes.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);

    if (!transcript || transcript.length < 2) {
      return res.status(422).json({
        success: false,
        message: "No speech detected. Try speaking closer to your microphone.",
      });
    }

    let extracted = null;
    try {
      extracted = await extractTransactionFromText({
        ai,
        Type,
        ThinkingLevel,
        text: transcript,
        allowedCategories,
      });
      extracted.note = `Voice: "${transcript.slice(0, 110)}"`;
    } catch {
      extracted = null;
    }

    return res.json({
      success: true,
      transcript,
      extracted,
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to transcribe voice right now. Please try again."
    );
  }
});

// POST /api/coach/chat
// Multi-turn Financial Coach grounded in the user's real SQLite ledger, budgets, subscriptions & triggers
const ALLOWED_ROUTES = new Set([
  "/budgets",
  "/analytics",
  "/goals",
  "/splits",
  "/transactions",
]);

router.post("/chat", aiScanLimiter, async (req, res) => {
  try {
    const { message, history } = req.body || {};
    if (typeof message !== "string" || !message.trim() || message.trim().length > 1500) {
      return res.status(400).json({
        success: false,
        message: "Please enter a question under 1,500 characters.",
      });
    }

    const { ai, Type, ThinkingLevel } = await createGeminiClient();
    const context = buildUserFinancialContext(req.user.id);

    const systemInstruction = `You are LifeLedger AI Coach — a sharp, warm, human-sounding personal finance coach built inside the user's dashboard.

Your job is to diagnose the user's REAL financial situation clearly, honestly, and concisely without walls of text or robotic jargon.

Tone & Quality Rules:
- Sound like a smart, friendly human advisor talking directly to ${context.userName}.
- ALWAYS ground answers in their real numbers from the snapshot below using ${context.currency} formatting (e.g. $556.90 or ₹12,500). Never invent merchants or numbers.
- Keep "summary" to 1-2 short, natural sentences that directly answer the question right away.
- Include 0 to 3 "findings" ONLY when pointing out concrete leaks, risks, or wins from their data. Each finding MUST have a short title (2-4 words), a crisp metric badge (e.g. "94% used", "+$19/mo", "44% payday"), severity ("danger" | "warning" | "good"), and ONE concise sentence explaining why it matters.
- Include 1 to 3 "actionSteps": short, specific, practical actions (max 16 words each) with exact numbers where possible.
- Pick the single most helpful "quickLink" route ONLY from: "/budgets", "/analytics", "/goals", "/splits", "/transactions" (or omit/empty if none fits).
- Provide 2-3 short, natural "followUps" questions the user would genuinely want to ask next.
- If the user greets you casually ("hi", "hello", "thanks"), keep it brief and friendly with 0 findings and helpful follow-up prompts.
- If the user has very little data logged, clearly say what is missing and guide them to log their first transactions or budgets.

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
          .slice(-8)
          .map((item) => ({
            role: item.role,
            parts: [{ text: item.text.trim().slice(0, 1200) }],
          }))
      : [];

    const chat = ai.chats.create({
      model: "gemini-4-hydrogen",
      history: sanitizedHistory,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: {
              type: Type.STRING,
              description: "1-2 short, clear conversational sentences directly answering the user",
            },
            findings: {
              type: Type.ARRAY,
              description: "Up to 3 concise diagnostic highlights from real numbers",
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  metric: { type: Type.STRING },
                  severity: {
                    type: Type.STRING,
                    description: "One of: danger, warning, good",
                  },
                  detail: { type: Type.STRING },
                },
                required: ["title", "metric", "severity", "detail"],
              },
            },
            actionSteps: {
              type: Type.ARRAY,
              description: "1-3 concrete, concise next steps",
              items: { type: Type.STRING },
            },
            quickLinkLabel: {
              type: Type.STRING,
              description: "Short CTA button text like 'Review Budgets' or empty string",
            },
            quickLinkRoute: {
              type: Type.STRING,
              description: "One of /budgets, /analytics, /goals, /splits, /transactions, or empty string",
            },
            followUps: {
              type: Type.ARRAY,
              description: "2-3 short follow-up questions the user can click next",
              items: { type: Type.STRING },
            },
          },
          required: ["summary", "findings", "actionSteps", "followUps"],
        },
      },
    });

    const response = await chat.sendMessage({
      message: message.trim(),
    });

    const rawText = (response.text || "").trim();
    if (!rawText) {
      return res.status(502).json({
        success: false,
        message: "AI Coach returned an empty response. Please try asking again.",
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.json({
        success: true,
        reply: rawText,
        structured: null,
      });
    }

    const summary = String(parsed.summary || "").trim();
    const findings = Array.isArray(parsed.findings)
      ? parsed.findings.slice(0, 3).map((f) => ({
          title: String(f?.title || "").trim().slice(0, 60),
          metric: String(f?.metric || "").trim().slice(0, 28),
          severity:
            f?.severity === "danger" || f?.severity === "warning"
              ? f.severity
              : "good",
          detail: String(f?.detail || "").trim().slice(0, 180),
        })).filter((f) => f.title && f.detail)
      : [];

    const actionSteps = Array.isArray(parsed.actionSteps)
      ? parsed.actionSteps
          .map((s) => String(s || "").trim().slice(0, 160))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const followUps = Array.isArray(parsed.followUps)
      ? parsed.followUps
          .map((s) => String(s || "").trim().slice(0, 90))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const rawRoute = String(parsed.quickLinkRoute || "").trim();
    const quickLink =
      ALLOWED_ROUTES.has(rawRoute) && String(parsed.quickLinkLabel || "").trim()
        ? {
            label: String(parsed.quickLinkLabel).trim().slice(0, 36),
            route: rawRoute,
          }
        : null;

    // Build clean plain-text summary for multi-turn conversation history
    const plainReply = [
      summary,
      ...findings.map((f) => `- ${f.title} (${f.metric}): ${f.detail}`),
      ...actionSteps.map((s) => `Action: ${s}`),
    ]
      .filter(Boolean)
      .join("\n");

    return res.json({
      success: true,
      reply: plainReply || summary,
      structured: {
        summary,
        findings,
        actionSteps,
        quickLink,
        followUps,
      },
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
