import { getCurrencyLocale, parseTransactionDate } from "./budgetCategories.js";

export const SUPPORTED_LOCALES = ["en-IN", "te-IN", "hi-IN"];
export const DEFAULT_LOCALE = "en-IN";

export const CURRENCY_LOCALES = {
  INR: "en-IN",
  USD: "en-US",
  EUR: "de-DE",
  GBP: "en-GB",
};

/**
 * Normalizes any incoming locale string to a supported LifeLedger UI locale.
 */
export function normalizeLocale(locale) {
  if (typeof locale !== "string") return DEFAULT_LOCALE;
  const trimmed = locale.trim();
  if (SUPPORTED_LOCALES.includes(trimmed)) {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("te")) return "te-IN";
  if (lower.startsWith("hi")) return "hi-IN";
  return DEFAULT_LOCALE;
}

/**
 * Ensures consistent Latin/Western digits (0-9) across all UI locales while
 * preserving localized month names, weekday names, and Indian digit grouping.
 */
export function withLatinDigits(locale = DEFAULT_LOCALE) {
  const safe = typeof locale === "string" && locale.trim() ? locale.trim() : DEFAULT_LOCALE;
  if (safe.includes("-u-")) {
    return safe;
  }
  return `${safe}-u-nu-latn`;
}

/**
 * Resolves the Intl locale for currency formatting so symbols and digit
 * grouping stay accurate to the chosen currency without garbled prefixes.
 */
export function getCurrencyFormatLocale(currency = "INR") {
  const code = typeof currency === "string" ? currency.toUpperCase().trim() : "INR";
  const baseLocale = CURRENCY_LOCALES[code] || getCurrencyLocale(code) || "en-US";
  return withLatinDigits(baseLocale);
}

/**
 * Formats a monetary value in the user's selected display currency.
 */
export function formatCurrencyAmount(
  amount,
  {
    currency = "INR",
    maximumFractionDigits = 0,
    minimumFractionDigits,
    signDisplay,
  } = {}
) {
  const numericAmount = Number(amount);
  const safeAmount = Number.isFinite(numericAmount) ? numericAmount : 0;
  const safeCurrency =
    typeof currency === "string" && currency.trim()
      ? currency.toUpperCase().trim()
      : "INR";

  const options = {
    style: "currency",
    currency: safeCurrency,
    maximumFractionDigits,
  };

  if (typeof minimumFractionDigits === "number") {
    options.minimumFractionDigits = minimumFractionDigits;
  }
  if (signDisplay) {
    options.signDisplay = signDisplay;
  }

  try {
    return new Intl.NumberFormat(getCurrencyFormatLocale(safeCurrency), options).format(
      safeAmount
    );
  } catch {
    return `${safeCurrency} ${safeAmount.toFixed(Math.max(0, maximumFractionDigits))}`;
  }
}

/**
 * Formats a numeric value using the active UI locale's grouping rules and
 * clean Latin numerals.
 */
export function formatNumber(value, locale = DEFAULT_LOCALE, options = {}) {
  const numeric = Number(value);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;

  try {
    return new Intl.NumberFormat(withLatinDigits(normalizeLocale(locale)), options).format(
      safeValue
    );
  } catch {
    return String(safeValue);
  }
}

/**
 * Formats large numbers compactly for charts and summary indicators.
 */
export function formatCompactNumber(
  value,
  locale = DEFAULT_LOCALE,
  { currency = null, maximumFractionDigits = 1 } = {}
) {
  const numeric = Number(value);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;

  const formatLocale = currency
    ? getCurrencyFormatLocale(currency)
    : withLatinDigits(normalizeLocale(locale));

  const options = {
    notation: "compact",
    compactDisplay: "short",
    maximumFractionDigits,
  };

  if (currency) {
    options.style = "currency";
    options.currency = String(currency).toUpperCase().trim();
  }

  try {
    return new Intl.NumberFormat(formatLocale, options).format(safeValue);
  } catch {
    return currency
      ? formatCurrencyAmount(safeValue, { currency, maximumFractionDigits: 0 })
      : formatNumber(safeValue, locale, { maximumFractionDigits });
  }
}

/**
 * Formats a percentage value (0-100 by default, or 0-1 when `isRatio: true`).
 */
export function formatPercent(
  value,
  locale = DEFAULT_LOCALE,
  fractionDigits = 0,
  { isRatio = false } = {}
) {
  const numeric = Number(value);
  const safeValue = Number.isFinite(numeric) ? numeric : 0;
  const ratio = isRatio ? safeValue : safeValue / 100;

  try {
    return new Intl.NumberFormat(withLatinDigits(normalizeLocale(locale)), {
      style: "percent",
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    }).format(ratio);
  } catch {
    const pct = isRatio ? safeValue * 100 : safeValue;
    return `${pct.toFixed(fractionDigits)}%`;
  }
}

function resolveDate(dateInput) {
  if (!dateInput) return null;
  if (dateInput instanceof Date) {
    return Number.isNaN(dateInput.getTime()) ? null : dateInput;
  }
  return parseTransactionDate(dateInput);
}

/**
 * Formats a calendar date in the active UI locale without UTC off-by-one shifts.
 */
export function formatLocalizedDate(
  dateInput,
  locale = DEFAULT_LOCALE,
  options = { day: "numeric", month: "short", year: "numeric" }
) {
  const date = resolveDate(dateInput);
  if (!date) return "";

  try {
    return new Intl.DateTimeFormat(
      withLatinDigits(normalizeLocale(locale)),
      options
    ).format(date);
  } catch {
    return date.toLocaleDateString("en-IN", options);
  }
}

/**
 * Formats a month and year heading (e.g. "December 2026" / "డిసెంబర్ 2026" / "दिसंबर 2026").
 */
export function formatMonthYear(
  year,
  monthIndex,
  locale = DEFAULT_LOCALE,
  monthStyle = "long"
) {
  const date = new Date(Number(year), Number(monthIndex), 1);
  if (Number.isNaN(date.getTime())) return "";

  return formatLocalizedDate(date, locale, {
    month: monthStyle,
    year: "numeric",
  });
}

/**
 * Formats a short month label for chart axes (e.g. "Dec", "డిసెం", "दिस॰").
 */
export function formatShortMonth(dateInput, locale = DEFAULT_LOCALE) {
  return formatLocalizedDate(dateInput, locale, { month: "short" });
}

/**
 * Formats a localized weekday label (e.g. "Mon", "సోమ", "सोम").
 */
export function formatWeekday(dateInput, locale = DEFAULT_LOCALE, style = "short") {
  return formatLocalizedDate(dateInput, locale, { weekday: style });
}

/**
 * Returns a localized relative label ("Today", "Yesterday", "Tomorrow") when
 * applicable, otherwise formats the date in the active UI locale.
 */
export function formatRelativeDateLabel(
  dateInput,
  locale = DEFAULT_LOCALE,
  t = null,
  referenceDate = new Date()
) {
  const date = resolveDate(dateInput);
  if (!date) return "";

  const ref = resolveDate(referenceDate) || new Date();
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startOfRef = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  const diffDays = Math.round((startOfDate.getTime() - startOfRef.getTime()) / 86400000);

  if (typeof t === "function") {
    if (diffDays === 0) return t("dates.today");
    if (diffDays === -1) return t("dates.yesterday");
    if (diffDays === 1) return t("dates.tomorrow");
  }

  return formatLocalizedDate(date, locale, {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === ref.getFullYear() ? undefined : "numeric",
  });
}

/**
 * Canonical English category -> translation key map under `categories.*`.
 * Stored database categories stay canonical English; UI layers translate via
 * `translateCategory(category, t)`.
 */
export const CATEGORY_KEY_MAP = {
  overall: "overall",
  custom: "custom",
  salary: "salary",
  freelance: "freelance",
  investment: "investment",
  investments: "investment",
  food: "food",
  dining: "foodDining",
  restaurant: "foodDining",
  "food & dining": "foodDining",
  groceries: "groceries",
  transport: "transport",
  transportation: "transportation",
  fuel: "transportation",
  commute: "transportation",
  shopping: "shopping",
  "online shopping": "shopping",
  bills: "bills",
  utilities: "utilitiesBills",
  electricity: "utilitiesBills",
  internet: "utilitiesBills",
  rent: "homeUtilities",
  home: "homeUtilities",
  "home & utilities": "homeUtilities",
  "utilities & bills": "utilitiesBills",
  "bills & utilities": "utilitiesBills",
  health: "health",
  medical: "healthcare",
  wellness: "healthFitness",
  fitness: "healthFitness",
  healthcare: "healthcare",
  "health & fitness": "healthFitness",
  entertainment: "entertainment",
  movies: "entertainment",
  movie: "entertainment",
  games: "entertainment",
  allowance: "allowance",
  "stipend / part-time": "stipendPartTime",
  scholarship: "scholarship",
  "canteen & mess": "canteenMess",
  "hostel / pg": "hostelPg",
  "textbooks & print": "textbooksPrint",
  books: "textbooksPrint",
  education: "kidsEducation",
  school: "kidsEducation",
  tuition: "kidsEducation",
  "campus transit": "campusTransit",
  subscriptions: "subscriptions",
  hangouts: "hangouts",
  "primary income": "primaryIncome",
  "secondary income": "secondaryIncome",
  "housing & emi": "housingEmi",
  "kids & education": "kidsEducation",
  "kids education": "kidsEducation",
  "family outings": "familyOutings",
  "insurance & tax": "insuranceTax",
  insurance: "insuranceTax",
  tax: "insuranceTax",
  "squad contribution": "squadContribution",
  "host deposit": "hostDeposit",
  "venue & stay": "venueStay",
  hotel: "venueStay",
  stay: "venueStay",
  "brunch & drinks": "brunchDrinks",
  "decor & props": "decorProps",
  decor: "decorProps",
  "outfits & glam": "outfitsGlam",
  "spa & activities": "spaActivities",
  "party transport": "partyTransport",
  "gifts & favors": "giftsFavors",
  savings: "savings",
  emergency: "emergencyFund",
  "emergency fund": "emergencyFund",
  "emergency reserve": "emergencyReserve",
  "emergency stash": "emergencyStash",
  travel: "travel",
  equipment: "techGear",
  "tech & gear": "techGear",
  "semester fees": "semesterFees",
  "laptop / gear": "laptopGear",
  "college trip": "collegeTrip",
  certification: "certification",
  "home downpayment": "homeDownpayment",
  "family vacation": "familyVacation",
  "family car": "familyCar",
  retirement: "retirement",
  "villa / resort pool": "villaResortPool",
  "bride surprise gift": "brideSurpriseGift",
  "yacht / experience": "yachtExperience",
  "glam & photo shoot": "glamPhotoShoot",
  "weekend reserve": "weekendReserve",
  shared: "shared",
  housing: "housing",
  events: "events",
  uncategorized: "uncategorized",
  other: "other",
};

/**
 * Maps a canonical English category string to its `categories.*` i18n key.
 */
export function getCategoryTranslationKey(category) {
  if (typeof category !== "string") return null;
  const normalized = category.toLowerCase().trim();
  if (!normalized) return null;
  const suffix = CATEGORY_KEY_MAP[normalized];
  return suffix ? `categories.${suffix}` : null;
}

/**
 * Translates a canonical category name for display while keeping custom or
 * unknown categories intact.
 */
export function translateCategory(category, t) {
  if (category === null || category === undefined) return "";
  const raw = String(category).trim();
  if (!raw) return "";
  if (typeof t !== "function") return raw;

  const key = getCategoryTranslationKey(raw);
  if (!key) return raw;

  const translated = t(key);
  return translated && translated !== key ? translated : raw;
}

/**
 * Translates a lifestyle metadata field (`label`, `shortLabel`, `tagline`, etc.).
 */
export function translateLifestyleField(modeId, field, t, fallback = "") {
  if (!modeId || !field) return fallback;
  if (typeof t !== "function") return fallback;
  const key = `lifestyles.${modeId}.${field}`;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

/**
 * Translates an ML persona archetype field (`name`, `shortBadge`, `tagline`, `heroTitle`).
 */
export function translatePersonaField(archetypeId, field, t, fallback = "") {
  if (!archetypeId || !field) return fallback;
  if (typeof t !== "function") return fallback;
  const key = `persona.archetypes.${archetypeId}.${field}`;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

const ARCHETYPE_NAME_TO_ID = {
  individual: "individual",
  student: "student",
  family: "family",
  bachelorette: "bachelorette",
  "wealth builder": "individual",
  "campus optimizer": "student",
  "household strategist": "family",
  "social & trip coordinator": "bachelorette",
};

/**
 * Translates an ML persona archetype name whether given as an ID ("student")
 * or canonical English name ("Campus Optimizer").
 */
export function translatePersonaName(archetypeNameOrId, t, fallback = "") {
  if (!archetypeNameOrId) return fallback;
  const normalized = String(archetypeNameOrId).toLowerCase().trim();
  const modeId = ARCHETYPE_NAME_TO_ID[normalized];
  if (!modeId) return fallback || String(archetypeNameOrId);
  return translatePersonaField(modeId, "name", t, fallback || String(archetypeNameOrId));
}

/**
 * Translates an ML persona trait label.
 */
export function translatePersonaTrait(traitKey, t, fallback = "") {
  if (!traitKey) return fallback;
  if (typeof t !== "function") return fallback;
  const key = `persona.traits.${traitKey}`;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

/**
 * Translates an ML persona dashboard widget title.
 */
export function translatePersonaWidget(widgetId, t, fallback = "") {
  if (!widgetId) return fallback;
  if (typeof t !== "function") return fallback;
  const key = `persona.widgets.${widgetId}`;
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

const AUTH_ERROR_KEY_MAP = {
  "invalid email or password": "auth.errors.invalidCredentials",
  "please provide a valid email and password": "auth.errors.missingCredentials",
  "please provide valid registration details": "auth.errors.allFieldsRequired",
  "please enter a valid name and email": "auth.errors.validNameAndEmail",
  "password must contain between 8 and 72 characters": "auth.errors.passwordLengthRange",
  "an account with this email already exists": "auth.errors.emailAlreadyExists",
  "too many login attempts. please try again after 15 minutes.": "auth.errors.tooManyLoginAttempts",
  "too many registration attempts. please try again after one hour.": "auth.errors.tooManyRegisterAttempts",
  "unable to log in": "auth.errors.loginFailed",
  "unable to create account": "auth.errors.registerFailed",
};

/**
 * Maps known backend authentication error strings to localized translation keys.
 */
export function translateAuthError(serverMessage, fallbackKey, t) {
  if (typeof t !== "function") {
    return serverMessage || "";
  }
  if (typeof serverMessage === "string" && serverMessage.trim()) {
    const normalized = serverMessage.trim().toLowerCase();
    const mappedKey = AUTH_ERROR_KEY_MAP[normalized];
    if (mappedKey) {
      return t(mappedKey);
    }
  }
  return t(fallbackKey);
}
