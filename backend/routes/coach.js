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

const PRIMARY_QUOTA_COOLDOWN_MS = 2 * 60 * 1000;
let primaryCooldownUntil = 0;

function isQuotaError(err) {
  const status = Number(err?.status || err?.response?.status) || 0;
  const msg = String(err?.message || "").toLowerCase();
  return (
    status === 429 ||
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("resource exhausted") ||
    msg.includes("resource_exhausted")
  );
}

function isTransientError(err) {
  const status = Number(err?.status || err?.response?.status) || 0;
  const msg = String(err?.message || "").toLowerCase();
  if (isQuotaError(err)) return true;
  if ([503, 504, 408].includes(status)) return true;
  if (
    msg.includes("unavailable") ||
    msg.includes("overloaded") ||
    msg.includes("high demand") ||
    msg.includes("timeout") ||
    msg.includes("etimedout")
  ) {
    return true;
  }
  return false;
}

function getOrderedModels() {
  if (Date.now() < primaryCooldownUntil) {
    return [FALLBACK_MODEL];
  }
  return [PRIMARY_MODEL, FALLBACK_MODEL];
}

function buildModelConfig(modelName, config) {
  if (!config || typeof config !== "object") return config;
  if (modelName === FALLBACK_MODEL && "thinkingConfig" in config) {
    const rest = { ...config };
    delete rest.thinkingConfig;
    return rest;
  }
  return config;
}

async function generateContentWithRetryAndFallback(ai, requestParams) {
  const modelsToTry = getOrderedModels();
  let lastError = null;

  for (const modelName of modelsToTry) {
    let attempts = 0;
    const maxRetries = 1;

    while (attempts <= maxRetries) {
      try {
        const response = await ai.models.generateContent({
          ...requestParams,
          model: modelName,
          config: buildModelConfig(modelName, requestParams.config),
        });
        return response;
      } catch (err) {
        lastError = err;
        attempts++;
        if (modelName === PRIMARY_MODEL && isQuotaError(err)) {
          primaryCooldownUntil = Date.now() + PRIMARY_QUOTA_COOLDOWN_MS;
          break;
        }
        if (!isTransientError(err) || attempts > maxRetries) {
          break;
        }
        await new Promise((resolve) => setTimeout(resolve, 600 * attempts));
      }
    }

    if (modelName === PRIMARY_MODEL && isTransientError(lastError)) {
      continue;
    }
    break;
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
    preferredLanguage: normalizeOutputLanguage(prefRow?.language),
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

const MULTILINGUAL_TRANSCRIPTION_PROMPT = `Transcribe this spoken personal finance transaction accurately into plain text.

Supported languages and mixed-speech styles:
- English
- Telugu (తెలుగు)
- Hindi (हिन्दी)
- Hinglish (Hindi-English mixed speech)
- Teluglish (Telugu-English mixed speech)

Strict rules:
1. Transcribe the speaker's actual words in their original language and script (use Telugu script for Telugu, Devanagari script for Hindi, Latin script for English, and natural mixed script for Hinglish/Teluglish).
2. Do NOT automatically translate Telugu or Hindi speech into English.
3. Preserve all spoken numbers, Indian numbering words (hundred/వందలు/सौ, thousand/వేలు/हज़ार, lakh/లక్షలు/लाख, crore/కోట్లు/करोड़), and currency expressions (rupees/రూపాయలు/रुपये, ₹, Rs) accurately as spoken.
4. Do NOT omit words that affect transaction meaning, including item or merchant names, payment methods (UPI, cash, PhonePe, Paytm, GPay, card), dates or relative dates, and income/expense action words.
5. Do NOT invent, guess, or add missing information that was not spoken.
6. Return ONLY the plain-text transcript with no labels, prefixes, or commentary. If no intelligible speech is present, return an empty string.`;

const SUPPORTED_OUTPUT_LANGUAGES = Object.freeze({
  "en-IN": {
    code: "en-IN",
    label: "English",
    scriptInstruction: "clean, concise natural English (Latin script)",
    examples: '"Vegetables", "Groceries", "Petrol", "Monthly Salary", "Auto Fare"',
    fallbackTitle: "Quick Entry",
  },
  "te-IN": {
    code: "te-IN",
    label: "Telugu (తెలుగు)",
    scriptInstruction: "natural, everyday Telugu written in Telugu script (తెలుగు)",
    examples: '"కూరగాయలు", "కిరాణా సరుకులు", "పెట్రోల్", "జీతం", "ఆటో ఛార్జీ"',
    fallbackTitle: "త్వరిత నమోదు",
  },
  "hi-IN": {
    code: "hi-IN",
    label: "Hindi (हिन्दी)",
    scriptInstruction: "natural, everyday Hindi written in Devanagari script (हिन्दी)",
    examples: '"सब्ज़ियाँ", "किराना", "पेट्रोल", "सैलरी", "ऑटो किराया"',
    fallbackTitle: "त्वरित प्रविष्टि",
  },
});

function normalizeOutputLanguage(language) {
  if (typeof language === "string") {
    const trimmed = language.trim();
    if (Object.prototype.hasOwnProperty.call(SUPPORTED_OUTPUT_LANGUAGES, trimmed)) {
      return trimmed;
    }
  }
  return "en-IN";
}

async function extractTransactionFromText({
  ai,
  Type,
  ThinkingLevel,
  text,
  allowedCategories,
  outputLanguage = "en-IN",
}) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const originalText = text.trim();
  const safeLanguage = normalizeOutputLanguage(outputLanguage);
  const langSpec = SUPPORTED_OUTPUT_LANGUAGES[safeLanguage];
  const otherCategory =
    allowedCategories.find((c) => c.toLowerCase() === "other") ||
    allowedCategories[allowedCategories.length - 1] ||
    "Other";

  const prompt = `Extract a single personal finance transaction from this user message, multilingual voice transcript, or bank/UPI alert:
"${originalText}"

Language & regional understanding:
- Understand English, Telugu (తెలుగు), Hindi (हिन्दी), Hinglish (Hindi-English mixed), and Teluglish (Telugu-English mixed) descriptions, regardless of the requested output language.
- Accurately parse spoken number words and Indian numbering formats into a standard numeric amount:
  - Currency words: rupees, Rs, ₹, రూపాయలు, रुपये / रुपए.
  - Hundreds (వంద/వందలు, सौ, sau), thousands (వెయ్యి/వేలు, हज़ार/हजार, hazaar, k), lakhs (1 lakh = 100000; లక్ష/లక్షలు, लाख), and crores (1 crore = 10000000; కోటి/కోట్లు, करोड़).
  - Common Indian spoken/fractional amounts: "ఐదు వందలు" / "पाँच सौ" / "paanch sau" = 500; "పదిహేను వందలు" / "వెయ్యి ఐదు వందలు" / "पंद्रह सौ" / "डेढ़ हज़ार" / "dedh hazaar" = 1500; "పది వేలు" / "दस हज़ार" / "das hazaar" = 10000; "ఒకటిన్నర లక్ష" / "ఒక లక్ష యాభై వేలు" / "डेढ़ लाख" / "dedh lakh" / "1.5 lakh" = 150000; "ढाई लाख" / "రెండున్నర లక్షలు" = 250000; "सवा लाख" = 125000.
- Understand income versus expense expressions across languages:
  - Set type to "income" ONLY if money was received, credited, earned, refunded, or paid to the user (e.g., salary, freelance, bonus, refund, జీతం/శాలరీ వచ్చింది, జమ అయింది, డబ్బులు వచ్చాయి, सैलरी आई, तनख्वाह मिली, पैसे मिले, क्रेडिट हुए, vachindi, mila, aaya).
  - Otherwise set type to "expense" (e.g., spent, paid, bought, debited, sent, ఖర్చు పెట్టాను, కొన్నాను, చెల్లించాను, కట్టాను, खर्च किए, खरीदा, दिए, पे किया, kharch kiya, pettanu, konnanu).
- Today's date is ${todayIso}. Resolve explicit and relative dates into YYYY-MM-DD format:
  - English: today, yesterday, day before yesterday, last Friday, etc.
  - Telugu/Teluglish: ఈరోజు / ఇవాళ / ee roju (today), నిన్న / ninna (yesterday), మొన్న / monna (2 days ago).
  - Hindi/Hinglish: आज / aaj (today), कल / kal (yesterday in past-tense transaction context), परसों / parso (2 days ago).
- Understand regional descriptions of common spending categories and payment methods (UPI, cash/నగదు/कैश, PhonePe/ఫోన్‌పే/फोनपे, Paytm/పేటీఎం/पेटीएम, GPay, card):
  - Map the "category" field strictly to one of these exact standardized strings (do NOT translate the category value): ${allowedCategories.join(", ")}.
  - Examples: కూరగాయలు/సరుకులు/కిరాణా/सब्ज़ी/किराना/राशन -> Groceries (or Food / Food & Dining if Groceries is not available); పెట్రోల్/డీజిల్/ఆటో/క్యాబ్/पेट्रोल/डीज़ल/ऑटो/कैब -> Transport; కరెంట్ బిల్లు/రీఛార్జ్/గ్యాస్/అద్దె/बिजली बिल/रिचार्ज/गैस/किराया -> Bills & Utilities (or Bills); మందులు/డాక్టర్/ఆసుపత్రి/दवाई/डॉक्टर/अस्पताल -> Health; జీతం/శాలరీ/सैलरी/तनख्वाह/वेतन -> Salary.
  - If the category is unclear or does not reasonably match any specific category in the list, choose "${otherCategory}".

Strict safety & output language rules:
1. NEVER guess, estimate, average, or invent an unclear or ambiguous amount.
2. If no single exact monetary amount is clearly stated (e.g., amount is missing, vague like "some money"/"కొంచెం డబ్బు"/"थोड़े पैसे", or a range/approximation like "200 or 300"/"రెండు మూడు వందలు"/"दो तीन सौ"/"around 400-500"), set amount to 0.
3. Do NOT mistake item quantities (e.g., "2 kg", "3 packs"), dates, or reference numbers for the monetary amount.
4. Transaction title output language (${langSpec.code} — ${langSpec.label}):
   - Write the "title" field cleanly and concisely in ${langSpec.scriptInstruction} (examples: ${langSpec.examples}), regardless of the input language.
   - Translate generic transaction descriptions accurately and naturally into ${langSpec.label} without altering the financial meaning or inventing details.
   - Do NOT unnecessarily translate merchant names, brand names, or proper nouns (e.g., Uber, Reliance Fresh, Starbucks, Swiggy, Zomato, PhonePe, Paytm, or person names like Ramesh); keep proper nouns intact while translating generic item/expense descriptions naturally into ${langSpec.label}.
   - Never invent a title that is not supported by the input.
5. Keep the note field as the original input text verbatim without translating it.`;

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
    ) || otherCategory;

  return {
    title: String(parsed.title || langSpec.fallbackTitle).trim().slice(0, 140),
    amount:
      Number.isFinite(cleanAmount) && cleanAmount > 0
        ? Number(cleanAmount.toFixed(2))
        : "",
    category: matchedCategory,
    date: validDate,
    type: cleanType,
    note: originalText.slice(0, 200),
  };
}

router.post("/parse-text", aiScanLimiter, async (req, res) => {
  try {
    const { text, categories, language } = req.body || {};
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
    const outputLanguage = normalizeOutputLanguage(language);
    const { ai, Type, ThinkingLevel } = await createGeminiClient();
    const extracted = await extractTransactionFromText({
      ai,
      Type,
      ThinkingLevel,
      text,
      allowedCategories,
      outputLanguage,
    });

    if (!extracted.amount) {
      return res.status(422).json({
        success: false,
        needsClarification: true,
        message:
          "Could not reliably extract a clear transaction amount. Please specify the exact amount and try again.",
        extracted,
      });
    }

    return res.json({ success: true, extracted });
  } catch (error) {
    return handleGeminiError(error, res, "Unable to parse that text right now. Please try again.");
  }
});

router.post("/transcribe-voice", aiScanLimiter, async (req, res) => {
  try {
    const { audioBase64, mimeType, categories, language } = req.body || {};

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
    const outputLanguage = normalizeOutputLanguage(language);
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
              text: MULTILINGUAL_TRANSCRIPTION_PROMPT,
            },
          ],
        },
      });
    } catch {
      // Fallback transcription attempt with PRIMARY_MODEL -> FALLBACK_MODEL if transcribe model is unavailable
      transcribeRes = await generateContentWithRetryAndFallback(ai, {
        contents: {
          parts: [
            { inlineData: { mimeType: safeMime, data: cleanedBase64 } },
            { text: MULTILINGUAL_TRANSCRIPTION_PROMPT },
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
        outputLanguage,
      });
      extracted.note = `Voice: "${transcript.slice(0, 180)}"`;
    } catch {
      extracted = null;
    }

    const needsClarification = !extracted || !extracted.amount;
    return res.json({
      success: true,
      transcript,
      extracted,
      ...(needsClarification
        ? {
            needsClarification: true,
            message:
              "Could not reliably extract a clear transaction amount. Please clarify the exact amount before saving.",
          }
        : {}),
    });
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
    const { message, history, language } = req.body || {};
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
    const outputLanguage = normalizeOutputLanguage(
      language || context.preferredLanguage
    );
    const langSpec = SUPPORTED_OUTPUT_LANGUAGES[outputLanguage];

    const systemInstruction = `You are LifeLedger AI Coach — a sharp, warm, human-sounding personal finance coach built inside the user's dashboard.
ALWAYS ground answers in their real numbers from the snapshot below using ${context.currency} formatting.
OUTPUT LANGUAGE REQUIREMENT (${langSpec.code} — ${langSpec.label}):
- Write EVERY user-facing text field ("summary", "findings[].title", "findings[].detail", "actionSteps[]", "quickLinkLabel", and "followUps[]") naturally in ${langSpec.scriptInstruction}.
- Use Western digits (0-9) for monetary figures, dates, and percentages so numbers stay clean and scannable.
- Keep "severity" strictly one of: "good", "warning", or "danger".
- Keep "quickLinkRoute" strictly one of: "/budgets", "/analytics", "/goals", "/splits", or "/transactions" (or empty string).
- Preserve the brand name "LifeLedger" and user-entered transaction/merchant/goal names naturally without inventing fake data.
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

    const modelsToTry = getOrderedModels();
    let lastError = null;
    let response = null;

    for (const modelName of modelsToTry) {
      let attempts = 0;
      const maxRetries = 1;

      while (attempts <= maxRetries) {
        try {
          const chat = ai.chats.create({
            model: modelName,
            history: sanitizedHistory,
            config: buildModelConfig(modelName, {
              systemInstruction,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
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
            }),
          });

          response = await chat.sendMessage({ message: message.trim() });
          if (response && response.text) {
            break;
          }
        } catch (err) {
          lastError = err;
          attempts++;
          if (modelName === PRIMARY_MODEL && isQuotaError(err)) {
            primaryCooldownUntil = Date.now() + PRIMARY_QUOTA_COOLDOWN_MS;
            break;
          }
          if (!isTransientError(err) || attempts > maxRetries) {
            break;
          }
          await new Promise((resolve) => setTimeout(resolve, 600 * attempts));
        }
      }

      if (response && response.text) {
        break;
      }
      if (modelName === PRIMARY_MODEL && isTransientError(lastError)) {
        continue;
      }
      break;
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
            title: String(f?.title || "").trim().slice(0, 80),
            metric: String(f?.metric || "").trim().slice(0, 32),
            severity:
              f?.severity === "danger" || f?.severity === "warning"
                ? f.severity
                : "good",
            detail: String(f?.detail || "").trim().slice(0, 240),
          }))
          .filter((f) => f.title && f.detail)
      : [];

    const actionSteps = Array.isArray(parsed.actionSteps)
      ? parsed.actionSteps
          .map((s) => String(s || "").trim().slice(0, 220))
          .filter(Boolean)
          .slice(0, 3)
      : [];
    const followUps = Array.isArray(parsed.followUps)
      ? parsed.followUps
          .map((s) => String(s || "").trim().slice(0, 120))
          .filter(Boolean)
          .slice(0, 3)
      : [];

    const rawRoute = String(parsed.quickLinkRoute || "").trim();
    const quickLink =
      ALLOWED_ROUTES.has(rawRoute) && String(parsed.quickLinkLabel || "").trim()
        ? {
            label: String(parsed.quickLinkLabel).trim().slice(0, 56),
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
