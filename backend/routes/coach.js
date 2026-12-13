const express = require("express");
const rateLimit = require("express-rate-limit");
const authenticateToken = require("../middleware/auth");

const User = require("../models/User");
const Preferences = require("../models/Preferences");
const Transaction = require("../models/Transaction");
const Budget = require("../models/Budget");
const Goal = require("../models/Goal");
const GroupExpense = require("../models/GroupExpense");

const {
  detectRecurringBills,
  detectBehavioralTriggers,
} = require("../ml/intelligenceEngine");

const router = express.Router();

const PRIMARY_MODEL = "gemini-4-hydrogen";
const FALLBACK_MODEL = "gemini-3.5-flash-lite";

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

function isTransientError(err) {
  const status = Number(err?.status || err?.response?.status) || 0;
  const msg = String(err?.message || "").toLowerCase();
  if ([503, 429, 504, 408].includes(status)) return true;
  if (
    msg.includes("unavailable") ||
    msg.includes("rate limit") ||
    msg.includes("quota") ||
    msg.includes("resource exhausted") ||
    msg.includes("overloaded") ||
    msg.includes("high demand") ||
    msg.includes("timeout") ||
    msg.includes("etimedout")
  ) {
    return true;
  }
  return false;
}

async function generateContentWithRetryAndFallback(ai, requestParams) {
  const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
  let lastError = null;

  for (const modelName of modelsToTry) {
    let attempts = 0;
    const maxRetries = modelName === PRIMARY_MODEL ? 2 : 1;

    while (attempts <= maxRetries) {
      try {
        const response = await ai.models.generateContent({
          ...requestParams,
          model: modelName,
        });
        return response;
      } catch (err) {
        lastError = err;
        attempts++;
        if (!isTransientError(err) || attempts > maxRetries) {
          break;
        }
        const delay = Math.pow(2, attempts - 1) * 1000;
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    if (modelName === PRIMARY_MODEL && isTransientError(lastError)) {
      console.warn(`Primary model ${PRIMARY_MODEL} encountered transient error. Falling back to ${FALLBACK_MODEL}...`);
      continue;
    } else {
      break;
    }
  }

  throw lastError;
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
  if (status === 429 || isTransientError(error)) {
    return res.status(429).json({
      success: false,
      message: "AI service is currently experiencing high demand. Please try again in a moment.",
    });
  }
  return res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
}

async function buildUserFinancialContext(userId) {
  const userRow = await User.findById(userId).select("name").lean();
  const prefRow = await Preferences.findOne({ user_id: userId }).lean();

  const transactions = await Transaction.find({ user_id: userId })
    .sort({ date: -1, _id: -1 })
    .lean();

  const budgets = await Budget.find({ user_id: userId }).lean();
  const goals = await Goal.find({ user_id: userId }).lean();
  const groupExpenses = await GroupExpense.find({
    user_id: userId,
    is_settlement: false,
  }).lean();

  const currency = prefRow?.currency || "USD";
  let curatedProfile = null;
  if (prefRow?.curated_profile) {
    try {
      curatedProfile =
        typeof prefRow.curated_profile === "object"
          ? prefRow.curated_profile
          : JSON.parse(prefRow.curated_profile);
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
    const limit = Number(b.limit_amount) || 0;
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

  const formattedTxForMl = transactions.map((t) => ({ ...t, id: t._id.toString() }));
  const recurring = detectRecurringBills(formattedTxForMl);
  const behavior = detectBehavioralTriggers(formattedTxForMl);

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
    archetype:
      curatedProfile?.archetypeName || prefRow?.lifestyle_mode || "Individual",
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
      groupExpenses
        .reduce((s, g) => s + (Number(g.amount) || 0), 0)
        .toFixed(2)
    ),
    recentTransactions: recentTx,
  };
}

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

    const response = await generateContentWithRetryAndFallback(ai, {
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
            title: { type: Type.STRING },
            amount: { type: Type.NUMBER },
            category: { type: Type.STRING },
            date: { type: Type.STRING },
            type: { type: Type.STRING },
            itemsSummary: { type: Type.STRING },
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

async function extractTransactionFromText({
  ai,
  Type,
  ThinkingLevel,
  text,
  allowedCategories,
}) {
  const todayIso = new Date().toISOString().slice(0, 10);

  const prompt = `Extract a single personal finance transaction from this user message, voice transcript, or bank/UPI alert:
"${text.trim()}"

Today's date is ${todayIso}. Resolve relative dates like "yesterday", "today", or "last Friday" into YYYY-MM-DD format.
Choose the single best category strictly from: ${allowedCategories.join(", ")}.
Set type to "income" if money was received/credited/earned/paid to the user; otherwise "expense".
If no clear monetary amount is mentioned, set amount to 0.
Keep the title clean and concise.`;

  const response = await generateContentWithRetryAndFallback(ai, {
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
          note: { type: Type.STRING },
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
    note: String(
      parsed.note || `Parsed from "${text.trim().slice(0, 60)}"`
    ).slice(0, 200),
  };
}

router.post("/parse-text", aiScanLimiter, async (req, res) => {
  try {
    const { text, categories } = req.body || {};
    if (
      typeof text !== "string" ||
      !text.trim() ||
      text.trim().length > 500
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a short description or bank SMS.",
      });
    }

    const allowedCategories = normalizeAllowedCategories(categories);
    const { ai, Type, ThinkingLevel } = await createGeminiClient();
    const extracted = await extractTransactionFromText({
      ai,
      Type,
      ThinkingLevel,
      text,
      allowedCategories,
    });

    return res.json({ success: true, extracted });
  } catch (error) {
    return handleGeminiError(error, res, "Unable to parse that text right now. Please try again.");
  }
});

router.post("/transcribe-voice", aiScanLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType, categories } = req.body || {};

    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      return res
        .status(400)
        .json({ success: false, message: "Please record a short voice note first." });
    }

    const baseMime = String(mimeType || "audio/webm")
      .split(";")[0]
      .trim()
      .toLowerCase();
    if (!ALLOWED_AUDIO_MIME_TYPES.has(baseMime)) {
      return res
        .status(400)
        .json({ success: false, message: "Unsupported audio format." });
    }

    const safeMime =
      baseMime === "audio/x-m4a" || baseMime === "audio/m4a"
        ? "audio/mp4"
        : baseMime;
    const cleanedBase64 = audioBase64
      .replace(/^data:audio\/[a-zA-Z0-9.+;= -]+;base64,/, "")
      .trim();

    if (cleanedBase64.length < 100) {
      return res
        .status(400)
        .json({ success: false, message: "Recording was too short." });
    }

    const allowedCategories = normalizeAllowedCategories(categories);
    const { ai: transcribeAi } = await createGeminiClient({
      apiVersion: "v1beta",
    });
    const { ai, Type, ThinkingLevel } = await createGeminiClient();

    let transcribeRes;
    try {
      transcribeRes = await transcribeAi.models.generateContent({
        model: "gemini-3.5-transcribe",
        contents: {
          parts: [
            { inlineData: { mimeType: safeMime, data: cleanedBase64 } },
            {
              text: "Transcribe this spoken personal finance transaction accurately into plain text.",
            },
          ],
        },
      });
    } catch (transcribeErr) {
      console.error("Transcribe model error:", transcribeErr);
      // Fallback transcription attempt with gemini-3.5-flash-lite if transcribe model overloaded
      transcribeRes = await generateContentWithRetryAndFallback(ai, {
        contents: {
          parts: [
            { inlineData: { mimeType: safeMime, data: cleanedBase64 } },
            { text: "Transcribe this spoken personal finance transaction accurately into plain text." },
          ],
        },
      });
    }

    const transcript = String(transcribeRes.text || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);
    if (!transcript || transcript.length < 2) {
      return res
        .status(422)
        .json({ success: false, message: "No speech detected." });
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

    return res.json({ success: true, transcript, extracted });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to transcribe voice right now. Please try again."
    );
  }
});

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
    if (
      typeof message !== "string" ||
      !message.trim() ||
      message.trim().length > 1500
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a question under 1,500 characters.",
      });
    }

    const { ai, Type, ThinkingLevel } = await createGeminiClient();
    const context = await buildUserFinancialContext(req.user.id);

    const systemInstruction = `You are LifeLedger AI Coach — a sharp, warm, human-sounding personal finance coach built inside the user's dashboard.
ALWAYS ground answers in their real numbers from the snapshot below using ${context.currency} formatting.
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

    const modelsToTry = [PRIMARY_MODEL, FALLBACK_MODEL];
    let lastError = null;
    let response = null;

    for (const modelName of modelsToTry) {
      let attempts = 0;
      const maxRetries = modelName === PRIMARY_MODEL ? 2 : 1;

      while (attempts <= maxRetries) {
        try {
          const chat = ai.chats.create({
            model: modelName,
            history: sanitizedHistory,
            config: {
              systemInstruction,
              thinkingConfig: modelName === PRIMARY_MODEL ? { thinkingLevel: ThinkingLevel.LOW } : undefined,
              responseMimeType: "application/json",
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  summary: { type: Type.STRING },
                  findings: {
                    type: Type.ARRAY,
                    items: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        metric: { type: Type.STRING },
                        severity: { type: Type.STRING },
                        detail: { type: Type.STRING },
                      },
                      required: ["title", "metric", "severity", "detail"],
                    },
                  },
                  actionSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
                  quickLinkLabel: { type: Type.STRING },
                  quickLinkRoute: { type: Type.STRING },
                  followUps: { type: Type.ARRAY, items: { type: Type.STRING } },
                },
                required: ["summary", "findings", "actionSteps", "followUps"],
              },
            },
          });

          response = await chat.sendMessage({ message: message.trim() });
          if (response && response.text) {
            break;
          }
        } catch (err) {
          lastError = err;
          attempts++;
          if (!isTransientError(err) || attempts > maxRetries) {
            break;
          }
          const delay = Math.pow(2, attempts - 1) * 1000;
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }

      if (response && response.text) {
        break;
      }
      if (modelName === PRIMARY_MODEL && isTransientError(lastError)) {
        console.warn(`Primary chat model ${PRIMARY_MODEL} encountered transient error. Falling back to ${FALLBACK_MODEL}...`);
        continue;
      } else {
        break;
      }
    }

    if (!response || !response.text) {
      throw lastError || new Error("AI Coach returned an empty response.");
    }

    const rawText = (response.text || "").trim();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return res.json({ success: true, reply: rawText, structured: null });
    }

    const summary = String(parsed.summary || "").trim();
    const findings = Array.isArray(parsed.findings)
      ? parsed.findings
          .slice(0, 3)
          .map((f) => ({
            title: String(f?.title || "").trim().slice(0, 60),
            metric: String(f?.metric || "").trim().slice(0, 28),
            severity:
              f?.severity === "danger" || f?.severity === "warning"
                ? f.severity
                : "good",
            detail: String(f?.detail || "").trim().slice(0, 180),
          }))
          .filter((f) => f.title && f.detail)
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
      structured: { summary, findings, actionSteps, quickLink, followUps },
    });
  } catch (error) {
    return handleGeminiError(
      error,
      res,
      "Unable to reach AI Financial Coach right now."
    );
  }
});

module.exports = router;
