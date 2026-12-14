import { useEffect, useMemo, useRef, useState } from "react";
import { useFinance } from "../context/FinanceContext";
import { useLanguage } from "../context/LanguageContext";
import API from "../services/api";
import AppShell from "../components/AppShell";
import ConfirmModal from "../components/ConfirmModal";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Plus,
  X,
  TrendingUp,
  TrendingDown,
  Receipt,
  CalendarDays,
  Filter,
  ChevronDown,
  Trash2,
  Pencil,
  ScanLine,
  Upload,
  Download,
  Sparkles,
  FileSpreadsheet,
  CheckCircle2,
  Mic,
  Square,
  Loader2,
  Repeat,
  ArrowUpDown,
  RotateCcw,
  Check,
} from "lucide-react";
import {
  formatLocalizedDate,
  translateCategory,
  translateLifestyleField,
} from "../utils/localeFormat";

const formatDate = (date, locale = "en-IN") =>
  formatLocalizedDate(date, locale, {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }) || String(date || "");

/* =========================================================
   CSV UTILITIES (RFC-4180 SAFE PARSE & EXPORT)
========================================================= */
function parseCsvLine(line) {
  const result = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function normalizeCsvDate(raw) {
  if (!raw) return new Date().toISOString().slice(0, 10);
  const str = String(raw).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;

  // Handle MM/DD/YYYY or DD-MM-YYYY
  const slashMatch = str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
  if (slashMatch) {
    let [, p1, p2, yr] = slashMatch;
    if (yr.length === 2) yr = `20${yr}`;
    const n1 = Number(p1);
    const n2 = Number(p2);
    // If first part > 12, it's DD/MM/YYYY; otherwise default MM/DD/YYYY
    const month = n1 > 12 ? n2 : n1;
    const day = n1 > 12 ? n1 : n2;
    const candidate = `${yr}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const d = new Date(`${candidate}T00:00:00Z`);
    if (Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === candidate) {
      return candidate;
    }
  }

  const parsed = new Date(str);
  if (Number.isFinite(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }
  return new Date().toISOString().slice(0, 10);
}

function parseBankCsvText(text, fallbackCategory = "Other", t) {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return {
      rows: [],
      error: t
        ? t("transactions.csv.errorMinRows")
        : "CSV must include a header row and at least one transaction row.",
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase());
  const findCol = (patterns) =>
    headers.findIndex((h) => patterns.some((p) => h.includes(p)));

  const titleCol = findCol(["title", "description", "merchant", "name", "memo", "particular", "narration"]);
  const amountCol = findCol(["amount", "value", "total", "price"]);
  const debitCol = findCol(["debit", "withdrawal", "outflow"]);
  const creditCol = findCol(["credit", "deposit", "inflow"]);
  const typeCol = findCol(["type", "direction"]);
  const categoryCol = findCol(["category", "tag", "group"]);
  const dateCol = findCol(["date", "posted", "time"]);

  if (titleCol === -1 && amountCol === -1 && debitCol === -1 && creditCol === -1) {
    return {
      rows: [],
      error: t
        ? t("transactions.csv.errorColumns")
        : "Could not detect Description or Amount columns. Try downloading the sample CSV format.",
    };
  }

  const rows = [];
  for (let i = 1; i < lines.length && rows.length < 250; i++) {
    const cols = parseCsvLine(lines[i]);
    if (cols.every((c) => !c)) continue;

    const rawTitle = titleCol >= 0 ? cols[titleCol] : `Imported Entry #${i}`;
    let amount = 0;
    let type = "expense";

    if (amountCol >= 0 && cols[amountCol]) {
      const cleaned = cols[amountCol].replace(/[^0-9.-]/g, "");
      const num = Number(cleaned);
      if (Number.isFinite(num) && num !== 0) {
        amount = Math.abs(num);
        if (num > 0 && typeCol === -1 && headers[amountCol].includes("net")) {
          type = "income";
        } else if (num < 0) {
          type = "expense";
        }
      }
    } else {
      const debitVal = debitCol >= 0 ? Number((cols[debitCol] || "").replace(/[^0-9.]/g, "")) : 0;
      const creditVal = creditCol >= 0 ? Number((cols[creditCol] || "").replace(/[^0-9.]/g, "")) : 0;
      if (creditVal > 0) {
        amount = creditVal;
        type = "income";
      } else if (debitVal > 0) {
        amount = debitVal;
        type = "expense";
      }
    }

    if (typeCol >= 0 && cols[typeCol]) {
      const t = cols[typeCol].toLowerCase();
      if (t.includes("inc") || t.includes("cred") || t.includes("dep")) {
        type = "income";
      } else if (t.includes("exp") || t.includes("deb") || t.includes("out")) {
        type = "expense";
      }
    }

    if (!rawTitle || !Number.isFinite(amount) || amount <= 0) continue;

    rows.push({
      title: rawTitle.slice(0, 140),
      amount: Math.round(amount * 100) / 100,
      type,
      category:
        categoryCol >= 0 && cols[categoryCol]
          ? cols[categoryCol].slice(0, 80)
          : fallbackCategory,
      date: dateCol >= 0 ? normalizeCsvDate(cols[dateCol]) : new Date().toISOString().slice(0, 10),
    });
  }

  if (rows.length === 0) {
    return {
      rows: [],
      error: t
        ? t("transactions.csv.errorNoPositiveRows")
        : "No valid transactions with positive amounts found in this CSV.",
    };
  }

  return { rows, error: "" };
}

function escapeCsvCell(val) {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function Transactions() {
  const {
    transactions = [],
    addTransaction,
    updateTransaction,
    deleteTransaction,
    bulkImportTransactions,
    totalIncome,
    totalExpenses,
    formatCurrency,
    currency,
    lifestyleMode,
    lifestyleConfig,
    showToast,
  } = useFinance();
  const { language, locale, t } = useLanguage();

  const localizedModeLabel = translateLifestyleField(
    lifestyleMode,
    "label",
    t,
    lifestyleConfig.label
  );

  const defaultCategory =
    lifestyleConfig.transactionCategories[3] ||
    lifestyleConfig.transactionCategories[0] ||
    "Other";

  const makeDefaultForm = () => ({
    title: "",
    category: defaultCategory,
    amount: "",
    type: "expense",
    date: new Date().toISOString().slice(0, 10),
    recurrenceInterval: "none",
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [sortBy, setSortBy] = useState("date_desc");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Receipt Scanner Modal state
  const [showScanModal, setShowScanModal] = useState(false);
  const [scanPreview, setScanPreview] = useState("");
  const [scanLoading, setScanLoading] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanSummaryNote, setScanSummaryNote] = useState("");
  const receiptInputRef = useRef(null);

  // Smart Bank CSV Import Modal state
  const [showCsvModal, setShowCsvModal] = useState(false);
  const [csvFileName, setCsvFileName] = useState("");
  const [csvPreviewRows, setCsvPreviewRows] = useState([]);
  const [csvError, setCsvError] = useState("");
  const [csvImporting, setCsvImporting] = useState(false);
  const csvInputRef = useRef(null);

  // Natural-Language / Bank-SMS / Voice Smart Entry state
  const [smartText, setSmartText] = useState("");
  const [smartParsing, setSmartParsing] = useState(false);
  const [smartError, setSmartError] = useState("");
  const [smartPreview, setSmartPreview] = useState(null);
  const [smartSaving, setSmartSaving] = useState(false);

  // Voice-to-Text recording state
  const [voiceState, setVoiceState] = useState("idle"); // "idle" | "recording" | "transcribing"
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceLevels, setVoiceLevels] = useState([0.22, 0.35, 0.5, 0.35, 0.22]);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const rafRef = useRef(null);
  const voiceTimerRef = useRef(null);
  const voiceCanceledRef = useRef(false);
  const speechRecRef = useRef(null);

  const [form, setForm] = useState(makeDefaultForm);

  const availableCategories = useMemo(() => {
    const list = [...lifestyleConfig.transactionCategories];
    if (form.category && !list.includes(form.category)) {
      list.unshift(form.category);
    }
    return list;
  }, [lifestyleConfig.transactionCategories, form.category]);

  // Available months and categories from recorded transactions for filter dropdowns
  const monthFilterOptions = useMemo(() => {
    const set = new Set();
    const now = new Date();
    set.add(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    transactions.forEach((tx) => {
      if (typeof tx.date === "string" && /^\d{4}-\d{2}/.test(tx.date)) {
        set.add(tx.date.slice(0, 7));
      }
    });
    return [...set]
      .sort((a, b) => b.localeCompare(a))
      .map((ym) => {
        const [y, m] = ym.split("-").map(Number);
        const label = formatLocalizedDate(new Date(y, m - 1, 1), locale, {
          month: "short",
          year: "numeric",
        });
        return { value: ym, label };
      });
  }, [transactions, locale]);

  const categoryFilterOptions = useMemo(() => {
    const set = new Set();
    transactions.forEach((tx) => {
      if (tx.category) set.add(tx.category);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [transactions]);

  const hasActiveFilters =
    Boolean(search.trim()) ||
    filter !== "all" ||
    monthFilter !== "all" ||
    categoryFilter !== "all";

  const resetFilters = () => {
    setSearch("");
    setFilter("all");
    setMonthFilter("all");
    setCategoryFilter("all");
    setSortBy("date_desc");
  };

  const filteredTransactions = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = transactions.filter((item) => {
      const title = String(item.title || "").toLowerCase();
      const category = String(item.category || "").toLowerCase();
      const localizedCategory = translateCategory(
        item.category || "",
        t
      ).toLowerCase();

      const matchesSearch =
        !query ||
        title.includes(query) ||
        category.includes(query) ||
        localizedCategory.includes(query);
      const matchesType = filter === "all" || item.type === filter;
      const matchesMonth =
        monthFilter === "all" || String(item.date || "").startsWith(monthFilter);
      const matchesCategory =
        categoryFilter === "all" ||
        String(item.category || "") === categoryFilter;

      return matchesSearch && matchesType && matchesMonth && matchesCategory;
    });

    return filtered.sort((a, b) => {
      if (sortBy === "date_asc") {
        return new Date(a.date) - new Date(b.date);
      }
      if (sortBy === "amount_desc") {
        return (Number(b.amount) || 0) - (Number(a.amount) || 0);
      }
      if (sortBy === "amount_asc") {
        return (Number(a.amount) || 0) - (Number(b.amount) || 0);
      }
      return new Date(b.date) - new Date(a.date);
    });
  }, [transactions, search, filter, monthFilter, categoryFilter, sortBy, t]);

  const viewIncome = useMemo(
    () =>
      hasActiveFilters
        ? filteredTransactions
            .filter((t) => t.type === "income")
            .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
        : totalIncome || 0,
    [hasActiveFilters, filteredTransactions, totalIncome]
  );

  const viewExpenses = useMemo(
    () =>
      hasActiveFilters
        ? filteredTransactions
            .filter((t) => t.type === "expense")
            .reduce((sum, t) => sum + (Number(t.amount) || 0), 0)
        : totalExpenses || 0,
    [hasActiveFilters, filteredTransactions, totalExpenses]
  );

  const openAddModal = () => {
    setEditingId(null);
    setForm(makeDefaultForm());
    setScanSummaryNote("");
    setFormError("");
    setShowModal(true);
  };

  const openEditModal = (item) => {
    setEditingId(item.id);
    setScanSummaryNote("");
    setForm({
      title: item.title || "",
      category: item.category || "Other",
      amount: String(item.amount ?? ""),
      type: item.type || "expense",
      date: item.date || new Date().toISOString().slice(0, 10),
      recurrenceInterval:
        item.is_recurring && item.recurrence_interval
          ? item.recurrence_interval
          : "none",
    });
    setFormError("");
    setShowModal(true);
  };

  const handleSubmitTransaction = async (e) => {
    e.preventDefault();
    setFormError("");

    const numericAmount = Number(form.amount);

    if (
      !form.title.trim() ||
      !Number.isFinite(numericAmount) ||
      numericAmount <= 0 ||
      !form.date
    ) {
      setFormError(t("transactions.validationError"));
      return;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category,
      amount: numericAmount,
      type: form.type,
      date: form.date,
      isRecurring: form.recurrenceInterval !== "none",
      recurrenceInterval: form.recurrenceInterval || "none",
    };

    setSubmitting(true);
    try {
      const result =
        editingId !== null
          ? await updateTransaction(editingId, payload)
          : await addTransaction(payload);

      if (result) {
        setForm(makeDefaultForm());
        setEditingId(null);
        setScanSummaryNote("");
        setShowModal(false);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;

    setDeleting(true);
    try {
      await deleteTransaction(pendingDelete.id);
      setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  // AI RECEIPT SCAN HANDLER
  const handleReceiptFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setScanError("");
    if (file.size > 5 * 1024 * 1024) {
      setScanError(t("transactions.receipt.tooLargeError"));
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setScanPreview(dataUrl);
      setScanLoading(true);
      try {
        const res = await API.post("/coach/scan-receipt", {
          imageBase64: dataUrl,
          mimeType: file.type || "image/jpeg",
          categories: lifestyleConfig.transactionCategories,
        });

        const extracted = res.data?.extracted;
        if (!extracted) {
          throw new Error(t("transactions.receipt.extractFailed"));
        }

        setEditingId(null);
        setForm({
          title: extracted.title || t("transactions.receipt.scannedDefaultTitle"),
          amount: extracted.amount ? String(extracted.amount) : "",
          category: extracted.category || defaultCategory,
          type: extracted.type === "income" ? "income" : "expense",
          date: extracted.date || new Date().toISOString().slice(0, 10),
        });
        setScanSummaryNote(
          extracted.itemsSummary || t("transactions.receipt.autoFilledNote")
        );
        setShowScanModal(false);
        setScanPreview("");
        setShowModal(true);
        showToast(t("transactions.receipt.scannedToast"), "success");
      } catch (err) {
        setScanError(
          err.response?.data?.message ||
            err.message ||
            t("transactions.receipt.scanFailed")
        );
      } finally {
        setScanLoading(false);
      }
    };
    reader.readAsDataURL(file);
  };

  // CSV IMPORT HANDLERS
  const handleCsvFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvError("");
    setCsvFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || "");
      const { rows, error } = parseBankCsvText(text, defaultCategory, t);
      if (error) {
        setCsvError(error);
        setCsvPreviewRows([]);
      } else {
        setCsvPreviewRows(rows);
      }
    };
    reader.readAsText(file);
  };

  const handleConfirmCsvImport = async () => {
    if (csvPreviewRows.length === 0) return;
    setCsvImporting(true);
    try {
      const res = await bulkImportTransactions(csvPreviewRows);
      if (res) {
        setShowCsvModal(false);
        setCsvPreviewRows([]);
        setCsvFileName("");
        setCsvError("");
      }
    } finally {
      setCsvImporting(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const today = new Date().toISOString().slice(0, 10);
    const sample = [
      "Date,Description,Category,Type,Amount",
      `${today},Blue Bottle Coffee,Food & Dining,expense,8.50`,
      `${today},Trader Joe's Market,Groceries,expense,64.20`,
      `${today},Client Retainer Payment,Freelance,income,1250.00`,
      `${today},City Metro Pass,Transport,expense,35.00`,
    ].join("\n");

    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "lifeledger-sample-statement.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  // CSV EXPORT HANDLER
  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      showToast(t("transactions.noTransactionsToExport"), "info");
      return;
    }

    const header = ["Date", "Description", "Category", "Type", `Amount (${currency || "INR"})`];
    const lines = [
      header.join(","),
      ...filteredTransactions.map((tx) =>
        [
          escapeCsvCell(tx.date),
          escapeCsvCell(tx.title),
          escapeCsvCell(tx.category || "Other"),
          escapeCsvCell(tx.type),
          escapeCsvCell(Number(tx.amount || 0).toFixed(2)),
        ].join(",")
      ),
    ];

    const blob = new Blob(["\uFEFF" + lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `lifeledger-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(
      t("transactions.exportedCount", { count: filteredTransactions.length }),
      "success"
    );
  };

  const applyExtractedTransaction = (ext, fallbackNote, openModalDirectly = false) => {
    const normalized = {
      title: ext.title || t("transactions.smartFill.quickEntryFallback"),
      amount:
        ext.amount !== "" && ext.amount !== undefined && Number(ext.amount) > 0
          ? Number(ext.amount)
          : "",
      type: ext.type === "income" ? "income" : "expense",
      category: ext.category || defaultCategory,
      date: ext.date || new Date().toISOString().slice(0, 10),
      note: ext.note || fallbackNote,
    };

    if (!openModalDirectly && normalized.amount !== "" && normalized.amount > 0) {
      setSmartPreview(normalized);
      return;
    }

    setSmartPreview(null);
    setEditingId(null);
    setFormError("");
    setScanSummaryNote(normalized.note);
    setForm({
      title: normalized.title,
      amount: normalized.amount !== "" ? String(normalized.amount) : "",
      type: normalized.type,
      category: normalized.category,
      date: normalized.date,
      recurrenceInterval: "none",
    });
    setShowModal(true);
  };

  const handleConfirmSmartPreview = async () => {
    if (!smartPreview || smartSaving) return;
    setSmartSaving(true);
    try {
      const saved = await addTransaction({
        title: smartPreview.title,
        amount: Number(smartPreview.amount),
        type: smartPreview.type,
        category: smartPreview.category,
        date: smartPreview.date,
      });
      if (saved) {
        setSmartPreview(null);
        setSmartText("");
      }
    } finally {
      setSmartSaving(false);
    }
  };

  const handleEditSmartPreview = () => {
    if (!smartPreview) return;
    applyExtractedTransaction(smartPreview, smartPreview.note, true);
  };

  const cleanupVoiceResources = () => {
    if (voiceTimerRef.current) {
      clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  };

  useEffect(() => {
    return () => {
      voiceCanceledRef.current = true;
      if (speechRecRef.current) {
        try {
          speechRecRef.current.abort();
        } catch {
          // ignore
        }
        speechRecRef.current = null;
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      cleanupVoiceResources();
    };
  }, []);

  const parseSmartTextString = async (rawText) => {
    const cleaned = String(rawText || "").trim();
    if (!cleaned || smartParsing) return;

    setSmartError("");
    setSmartPreview(null);
    setSmartParsing(true);
    try {
      const res = await API.post("/coach/parse-text", {
        text: cleaned,
        categories: lifestyleConfig.transactionCategories,
        language,
      });

      if (res.data?.success && res.data.extracted) {
        applyExtractedTransaction(
          res.data.extracted,
          t("transactions.smartFill.readyToSaveNote")
        );
        setSmartText("");
      } else {
        setSmartError(res.data?.message || t("transactions.smartFill.parseFailed"));
      }
    } catch (err) {
      setSmartError(
        err.response?.data?.message || t("transactions.smartFill.parseFailed")
      );
    } finally {
      setSmartParsing(false);
    }
  };

  const handleSmartTextParse = async (e) => {
    e.preventDefault();
    await parseSmartTextString(smartText);
  };

  const processRecordedVoiceBlob = async (blob, mimeType) => {
    setVoiceState("transcribing");
    setSmartError("");
    setSmartPreview(null);

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(String(reader.result || ""));
        reader.onerror = () =>
          reject(new Error(t("transactions.smartFill.readAudioFailed")));
        reader.readAsDataURL(blob);
      });

      const res = await API.post("/coach/transcribe-voice", {
        audioBase64: dataUrl,
        mimeType: mimeType || blob.type || "audio/webm",
        categories: lifestyleConfig.transactionCategories,
        language,
      });

      if (!res.data?.success) {
        throw new Error(
          res.data?.message || t("transactions.smartFill.transcribeFailed")
        );
      }

      const transcript = res.data.transcript || "";
      const ext = res.data.extracted;

      if (
        !res.data.needsClarification &&
        ext &&
        ext.amount !== "" &&
        Number(ext.amount) > 0
      ) {
        setSmartText("");
        applyExtractedTransaction(
          ext,
          t("transactions.smartFill.heardNote", { transcript })
        );
      } else if (transcript) {
        setSmartText(transcript);
        setSmartError(
          res.data.needsClarification
            ? t("transactions.smartFill.voiceClarificationHint")
            : res.data.message || t("transactions.smartFill.voiceClarificationHint")
        );
        showToast(t("transactions.smartFill.voiceConvertedToast"), "info");
      } else {
        setSmartError(t("transactions.smartFill.noSpeechDetected"));
      }
    } catch (err) {
      setSmartError(
        err.response?.data?.message ||
          err.message ||
          t("transactions.smartFill.transcribeFailed")
      );
    } finally {
      setVoiceState("idle");
      setVoiceSeconds(0);
    }
  };

  const startBrowserSpeechFallback = () => {
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setSmartError(t("transactions.smartFill.micUnsupportedDetailed"));
      return;
    }

    setSmartError("");
    const recognition = new SpeechRec();
    recognition.lang = language || "en-IN";
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    speechRecRef.current = recognition;

    let finalTranscript = "";
    setVoiceState("recording");
    setVoiceSeconds(0);
    voiceTimerRef.current = setInterval(() => {
      setVoiceSeconds((prev) => prev + 1);
    }, 1000);

    recognition.onresult = (event) => {
      let combined = "";
      for (let i = 0; i < event.results.length; i++) {
        combined += event.results[i][0].transcript;
      }
      finalTranscript = combined.trim();
      setSmartText(finalTranscript);
    };

    recognition.onerror = (event) => {
      cleanupVoiceResources();
      speechRecRef.current = null;
      setVoiceState("idle");
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setSmartError(t("transactions.smartFill.micBlocked"));
      } else if (event.error !== "aborted") {
        setSmartError(t("transactions.smartFill.captureFailed"));
      }
    };

    recognition.onend = async () => {
      cleanupVoiceResources();
      speechRecRef.current = null;
      setVoiceState("idle");
      if (!voiceCanceledRef.current && finalTranscript) {
        await parseSmartTextString(
          finalTranscript,
          t("transactions.smartFill.voiceTranscribedNote")
        );
      }
    };

    recognition.start();
  };

  const handleStartVoiceRecording = async () => {
    if (voiceState !== "idle" || smartParsing) return;
    setSmartError("");
    voiceCanceledRef.current = false;

    const canRecordMedia =
      typeof navigator !== "undefined" &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof window.MediaRecorder !== "undefined";

    if (!canRecordMedia) {
      startBrowserSpeechFallback();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;

      const candidateMimes = [
        "audio/webm;codecs=opus",
        "audio/webm",
        "audio/mp4",
        "audio/ogg;codecs=opus",
      ];
      const chosenMime =
        candidateMimes.find((m) => window.MediaRecorder.isTypeSupported?.(m)) || "";

      const recorder = chosenMime
        ? new window.MediaRecorder(stream, { mimeType: chosenMime })
        : new window.MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedMime = recorder.mimeType || chosenMime || "audio/webm";
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        cleanupVoiceResources();

        if (voiceCanceledRef.current) {
          setVoiceState("idle");
          setVoiceSeconds(0);
          return;
        }

        const blob = new Blob(chunks, { type: recordedMime });
        if (blob.size < 400) {
          setVoiceState("idle");
          setVoiceSeconds(0);
          setSmartError(t("transactions.smartFill.recordingTooShort"));
          return;
        }

        processRecordedVoiceBlob(blob, recordedMime);
      };

      // Live microphone waveform bars using Web Audio API AnalyserNode
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioContextRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          const tickLevels = () => {
            if (!audioContextRef.current) return;
            analyser.getByteFrequencyData(freqData);
            const buckets = [2, 5, 9, 13, 18].map((idx) => {
              const raw = (freqData[idx] || 0) / 255;
              return Math.max(0.18, Math.min(1, raw * 1.45));
            });
            setVoiceLevels(buckets);
            rafRef.current = requestAnimationFrame(tickLevels);
          };
          rafRef.current = requestAnimationFrame(tickLevels);
        }
      } catch {
        // Waveform visualization is optional; recording still proceeds
      }

      recorder.start(250);
      setVoiceState("recording");
      setVoiceSeconds(0);

      voiceTimerRef.current = setInterval(() => {
        setVoiceSeconds((prev) => {
          const next = prev + 1;
          if (next >= 25 && mediaRecorderRef.current?.state === "recording") {
            mediaRecorderRef.current.stop();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      cleanupVoiceResources();
      setVoiceState("idle");
      if (err?.name === "NotAllowedError" || err?.name === "PermissionDeniedError") {
        setSmartError(t("transactions.smartFill.micPermissionDenied"));
      } else if (err?.name === "NotFoundError") {
        setSmartError(t("transactions.smartFill.noMicDetected"));
      } else {
        setSmartError(t("transactions.smartFill.micAccessFailed"));
      }
    }
  };

  const handleStopVoiceRecording = () => {
    voiceCanceledRef.current = false;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleCancelVoiceRecording = () => {
    voiceCanceledRef.current = true;
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // ignore
      }
      speechRecRef.current = null;
      cleanupVoiceResources();
      setVoiceState("idle");
      setVoiceSeconds(0);
      return;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      cleanupVoiceResources();
      setVoiceState("idle");
      setVoiceSeconds(0);
    }
  };

  const formattedVoiceTimer = `${Math.floor(voiceSeconds / 60)}:${String(
    voiceSeconds % 60
  ).padStart(2, "0")}`;

  return (
    <AppShell
      activePage="Transactions"
      eyebrow={t("transactions.ledgerEyebrow", { mode: localizedModeLabel })}
      title={t("transactions.title")}
      subtitle={t("transactions.subtitle")}
      pageClassName="tek-transactions"
      headerAction={
        <div className="bento-tool-row">
          <button
            className="bento-tool-btn ai-scan"
            type="button"
            onClick={() => {
              setScanError("");
              setScanPreview("");
              setShowScanModal(true);
            }}
          >
            <ScanLine size={16} /> {t("transactions.receipt.scanButton")}
          </button>

          <button
            className="bento-tool-btn"
            type="button"
            onClick={() => {
              setCsvError("");
              setCsvPreviewRows([]);
              setCsvFileName("");
              setShowCsvModal(true);
            }}
          >
            <Upload size={16} /> {t("transactions.csv.importButton")}
          </button>

          <button
            className="bento-tool-btn"
            type="button"
            onClick={handleExportCsv}
          >
            <Download size={16} /> {t("transactions.exportButtonShort")}
          </button>

          <button className="tek-add-button" type="button" onClick={openAddModal}>
            <Plus size={18} /> {t("transactions.addTransaction")}
          </button>
        </div>
      }
    >
      <section className="tek-stats-grid">
        <div className="tek-stat-card bento-3d-card bento-stagger-1">
          <div className="tek-stat-top">
            <span className="tek-stat-icon income"><TrendingUp size={19} /></span>
            <span className="tek-stat-change">
              {hasActiveFilters
                ? t("transactions.stats.filtered")
                : t("transactions.stats.inflow")}
            </span>
          </div>
          <span className="tek-stat-label">
            {hasActiveFilters
              ? t("transactions.stats.matchingIncome")
              : t("transactions.stats.totalIncomeLabel")}
          </span>
          <h2 className="ll-tabular">{formatCurrency(viewIncome)}</h2>
          <div className="tek-stat-foot">
            {hasActiveFilters
              ? t("transactions.stats.inCurrentFilter")
              : t("transactions.stats.allRecordedInflows")}
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-2">
          <div className="tek-stat-top">
            <span className="tek-stat-icon expense"><TrendingDown size={19} /></span>
            <span className="tek-stat-change">
              {hasActiveFilters
                ? t("transactions.stats.filtered")
                : t("transactions.stats.outflow")}
            </span>
          </div>
          <span className="tek-stat-label">
            {hasActiveFilters
              ? t("transactions.stats.matchingExpenses")
              : t("transactions.stats.totalExpensesLabel")}
          </span>
          <h2 className="ll-tabular">{formatCurrency(viewExpenses)}</h2>
          <div className="tek-stat-foot">
            {hasActiveFilters
              ? t("transactions.stats.inCurrentFilter")
              : t("transactions.stats.allRecordedExpenses")}
          </div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-3">
          <div className="tek-stat-top">
            <span className="tek-stat-icon"><Receipt size={19} /></span>
            <span className="tek-stat-change">
              {t("transactions.stats.recorded")}
            </span>
          </div>
          <span className="tek-stat-label">
            {hasActiveFilters
              ? t("transactions.stats.matchingRecords")
              : t("transactions.stats.totalRecords")}
          </span>
          <h2 className="ll-tabular">
            {hasActiveFilters ? filteredTransactions.length : transactions.length}
          </h2>
          <div className="tek-stat-foot">
            {hasActiveFilters
              ? t("transactions.stats.outOfTotalEntries", {
                  count: transactions.length,
                })
              : t("transactions.stats.savedEntries")}
          </div>
        </div>
      </section>

      {/* NATURAL-LANGUAGE / VOICE / BANK-SMS SMART QUICK-ADD BAR */}
      <section className="bento-smart-entry-bar">
        {voiceState === "recording" ? (
          <div className="bento-smart-entry-form recording" role="status" aria-live="polite">
            <div className="bento-voice-bars" aria-hidden="true">
              {voiceLevels.map((lvl, idx) => (
                <span
                  key={idx}
                  className="bento-voice-bar"
                  style={{ transform: `scaleY(${lvl})` }}
                />
              ))}
            </div>

            <div className="bento-voice-status-text">
              <strong>{t("transactions.smartFill.listening")}</strong>
              <span>
                {smartText
                  ? `"${smartText}"`
                  : t("transactions.smartFill.listeningExample")}
              </span>
            </div>

            <span className="bento-voice-timer ll-tabular">{formattedVoiceTimer}</span>

            <button
              type="button"
              className="bento-voice-cancel-btn"
              onClick={handleCancelVoiceRecording}
            >
              {t("common.cancel")}
            </button>

            <button
              type="button"
              className="bento-voice-stop-btn"
              onClick={handleStopVoiceRecording}
            >
              <Square size={12} fill="currentColor" />{" "}
              {t("transactions.smartFill.stopAndFill")}
            </button>
          </div>
        ) : voiceState === "transcribing" ? (
          <div className="bento-smart-entry-form transcribing" role="status" aria-live="polite">
            <span className="bento-smart-entry-icon" aria-hidden="true">
              <Loader2 size={16} className="ll-spin" />
            </span>
            <div className="bento-voice-status-text">
              <strong>{t("transactions.smartFill.convertingTitle")}</strong>
              <span>{t("transactions.smartFill.convertingSubtitle")}</span>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSmartTextParse} className="bento-smart-entry-form">
            <span className="bento-smart-entry-icon" aria-hidden="true">
              <Sparkles size={16} />
            </span>
            <input
              type="text"
              placeholder={t("transactions.smartFill.placeholder")}
              value={smartText}
              onChange={(e) => {
                setSmartText(e.target.value);
                if (smartError) setSmartError("");
              }}
              disabled={smartParsing}
              maxLength={500}
            />
            <button
              type="button"
              className="bento-voice-mic-btn"
              onClick={handleStartVoiceRecording}
              disabled={smartParsing}
              title={t("transactions.smartFill.speakTooltip")}
              aria-label={t("transactions.smartFill.recordVoiceAria")}
            >
              <Mic size={15} /> {t("transactions.smartFill.voiceButton")}
            </button>
            <button
              type="submit"
              className="bento-accent-btn bento-smart-entry-btn"
              disabled={smartParsing || !smartText.trim()}
            >
              {smartParsing
                ? t("transactions.smartFill.parsing")
                : t("transactions.smartFill.badge")}
            </button>
          </form>
        )}
        {smartError && <p className="bento-smart-entry-error">{smartError}</p>}

        {/* 1-TAP CONFIRM & SAVE PREVIEW CARD */}
        {smartPreview && (
          <div
            className="ll-smart-preview-card"
            role="region"
            aria-label={t("transactions.smartFill.confirmParsedAria")}
          >
            <div className="ll-smart-preview-info">
              <div className="ll-smart-preview-top">
                <strong>{smartPreview.title}</strong>
                <span className={`ll-smart-preview-amount ll-tabular ${smartPreview.type}`}>
                  {smartPreview.type === "income" ? "+" : "-"}
                  {formatCurrency(smartPreview.amount)}
                </span>
              </div>
              <div className="ll-smart-preview-meta">
                <span>
                  {smartPreview.type === "income"
                    ? t("transactions.income")
                    : t("transactions.expense")}
                </span>
                <span aria-hidden="true">·</span>
                <span>{translateCategory(smartPreview.category, t)}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDate(smartPreview.date, locale)}</span>
                {smartPreview.note && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="ll-smart-preview-note">{smartPreview.note}</span>
                  </>
                )}
              </div>
            </div>

            <div className="ll-smart-preview-actions">
              <button
                type="button"
                className="bento-accent-btn compact"
                onClick={handleConfirmSmartPreview}
                disabled={smartSaving}
              >
                <Check size={14} />
                {smartSaving
                  ? t("common.saving")
                  : t("transactions.smartFill.saveNow")}
              </button>
              <button
                type="button"
                className="bento-tool-btn compact"
                onClick={handleEditSmartPreview}
                disabled={smartSaving}
              >
                <Pencil size={13} /> {t("common.edit")}
              </button>
              <button
                type="button"
                className="ll-smart-dismiss-btn"
                onClick={() => setSmartPreview(null)}
                disabled={smartSaving}
                aria-label={t("transactions.smartFill.dismissPreview")}
                title={t("transactions.smartFill.dismiss")}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="tek-panel tek-inventory-panel bento-3d-card bento-stagger-4">
        <div className="tek-section-heading">
          <div>
            <span className="tek-section-label">
              {t("transactions.activityHistory")}
            </span>
            <h3>{t("transactions.ledgerTitle")}</h3>
          </div>
          <span className="tek-record-count">
            {t("transactions.recordsFound", {
              count: filteredTransactions.length,
            })}
          </span>
        </div>

        <div className="tek-transaction-toolbar ll-tx-toolbar-enhanced">
          <div className="tek-search-box">
            <Search size={18} />
            <input
              type="text"
              placeholder={t("transactions.searchPlaceholder")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="ll-tx-filter-group">
            <div className="tek-filter-control">
              <CalendarDays size={15} />
              <select
                aria-label={t("a11y.filterByMonth")}
                value={monthFilter}
                onChange={(e) => setMonthFilter(e.target.value)}
              >
                <option value="all">{t("transactions.filterAllMonths")}</option>
                {monthFilterOptions.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </div>

            <div className="tek-filter-control">
              <Filter size={15} />
              <select
                aria-label={t("a11y.filterByCategory")}
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="all">{t("transactions.filterAllCategories")}</option>
                {categoryFilterOptions.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, t)}
                  </option>
                ))}
              </select>
              <ChevronDown size={14} />
            </div>

            <div className="tek-filter-control">
              <Filter size={15} />
              <select
                aria-label={t("a11y.filterByType")}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">{t("transactions.filterAll")}</option>
                <option value="income">{t("transactions.filterIncome")}</option>
                <option value="expense">{t("transactions.filterExpense")}</option>
              </select>
              <ChevronDown size={14} />
            </div>

            <div className="tek-filter-control">
              <ArrowUpDown size={15} />
              <select
                aria-label={t("a11y.sortTransactions")}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
              >
                <option value="date_desc">{t("transactions.sortNewest")}</option>
                <option value="date_asc">{t("transactions.sortOldest")}</option>
                <option value="amount_desc">{t("transactions.sortHighest")}</option>
                <option value="amount_asc">{t("transactions.sortLowest")}</option>
              </select>
              <ChevronDown size={14} />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                className="ll-reset-filters-btn"
                onClick={resetFilters}
                title={t("a11y.clearAllFilters")}
              >
                <RotateCcw size={13} /> {t("transactions.resetFilters")}
              </button>
            )}
          </div>
        </div>

        <div className="tek-inventory-table">
          <div className="tek-inventory-header">
            <span>{t("transactions.description")}</span>
            <span>{t("transactions.category")}</span>
            <span>{t("transactions.date")}</span>
            <span>{t("transactions.amount")}</span>
            <span>{t("transactions.action")}</span>
          </div>

          {filteredTransactions.length > 0 ? (
            filteredTransactions.map((item) => (
              <div className="tek-inventory-row" key={item.id}>
                <div className="tek-inventory-name">
                  <span className={`tek-transaction-icon ${item.type}`}>
                    {item.type === "income"
                      ? <ArrowDownLeft size={19} />
                      : <ArrowUpRight size={19} />}
                  </span>
                  <div>
                    <strong>{item.title}</strong>
                    <span className="ll-tx-submeta">
                      {item.type === "income"
                        ? t("transactions.inflowTag")
                        : t("transactions.expenseTag")}
                      {Boolean(item.is_recurring) &&
                        item.recurrence_interval &&
                        item.recurrence_interval !== "none" && (
                          <>
                            {" · "}
                            <Repeat size={11} className="ll-inline-icon" />{" "}
                            {t("transactions.repeatsInterval", {
                              interval: t(
                                `transactions.recurrenceIntervals.${item.recurrence_interval}`,
                                { defaultValue: item.recurrence_interval }
                              ),
                            })}
                          </>
                        )}
                    </span>
                  </div>
                </div>

                <span className="tek-category-tag">
                  {translateCategory(item.category, t)}
                </span>

                <span className="tek-inventory-date">
                  <CalendarDays size={14} /> {formatDate(item.date, locale)}
                </span>

                <strong className={`tek-inventory-amount ll-tabular ${item.type}`}>
                  {item.type === "income" ? "+" : "-"}
                  {formatCurrency(item.amount)}
                </strong>

                <div className="tek-row-actions">
                  <button
                    type="button"
                    className="tek-edit-button"
                    title={t("transactions.editTooltip")}
                    aria-label={t("a11y.editItem", { name: item.title })}
                    onClick={() => openEditModal(item)}
                  >
                    <Pencil size={15} />
                  </button>

                  <button
                    type="button"
                    className="tek-delete-button"
                    title={t("transactions.deleteTooltip")}
                    aria-label={t("a11y.deleteItem", { name: item.title })}
                    onClick={() => setPendingDelete(item)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))
          ) : (
            <div className="tek-empty-state">
              <Receipt size={34} />
              <h3>{t("transactions.emptyTitle")}</h3>
              <p>{t("transactions.emptySubtitle")}</p>
            </div>
          )}
        </div>

        <div className="tek-database-footer">
          <span>{t("transactions.transactionSummary")}</span>
          <span>
            {t("transactions.showingOfRecords", {
              shown: filteredTransactions.length,
              total: transactions.length,
            })}
          </span>
        </div>
      </section>

      {/* ADD / EDIT TRANSACTION MODAL */}
      {showModal && (
        <div
          className="tek-modal-overlay"
          onClick={() => !submitting && setShowModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-label">
                  {editingId !== null
                    ? t("transactions.editEntryEyebrow")
                    : t("transactions.newEntryEyebrow")}
                </span>
                <h2>
                  {editingId !== null
                    ? t("transactions.editTransaction")
                    : t("transactions.addTransaction")}
                </h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowModal(false)}
                aria-label={t("a11y.close")}
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            {scanSummaryNote && (
              <div className="bento-ai-banner">
                <Sparkles size={15} />
                <span>
                  <strong>{t("transactions.autoFilledPrefix")}</strong>{" "}
                  {scanSummaryNote}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmitTransaction}>
              {formError && <p className="tek-form-error">{formError}</p>}

              <label>{t("transactions.transactionName")}</label>
              <input
                required
                type="text"
                placeholder={t("transactions.transactionNamePlaceholder")}
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                disabled={submitting}
              />

              <label>{t("transactions.transactionType")}</label>
              <div className="tek-type-selector">
                <button
                  type="button"
                  className={form.type === "income" ? "selected income" : ""}
                  onClick={() => setForm({ ...form, type: "income" })}
                  disabled={submitting}
                >
                  <TrendingUp size={17} /> {t("transactions.income")}
                </button>
                <button
                  type="button"
                  className={form.type === "expense" ? "selected expense" : ""}
                  onClick={() => setForm({ ...form, type: "expense" })}
                  disabled={submitting}
                >
                  <TrendingDown size={17} /> {t("transactions.expense")}
                </button>
              </div>

              <label>
                {t("transactions.amountWithCurrency", {
                  currency: currency || "USD",
                })}
              </label>
              <input
                required
                min="0.01"
                step="any"
                type="number"
                placeholder={t("transactions.enterAmount")}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                disabled={submitting}
              />

              <label>
                {t("transactions.categoryWithMode", {
                  mode: localizedModeLabel,
                })}
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                disabled={submitting}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {translateCategory(cat, t)}
                  </option>
                ))}
              </select>

              <div className="ll-modal-two-col">
                <div>
                  <label>{t("transactions.date")}</label>
                  <input
                    required
                    type="date"
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    disabled={submitting}
                  />
                </div>

                <div>
                  <label className="ll-label-inline">
                    <Repeat size={13} /> {t("transactions.repeat")}
                  </label>
                  <select
                    value={form.recurrenceInterval || "none"}
                    onChange={(e) =>
                      setForm({ ...form, recurrenceInterval: e.target.value })
                    }
                    disabled={submitting}
                  >
                    <option value="none">{t("transactions.oneTime")}</option>
                    <option value="monthly">{t("transactions.repeatMonthly")}</option>
                    <option value="weekly">{t("transactions.repeatWeekly")}</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="tek-add-button tek-submit-button"
                disabled={submitting}
              >
                {editingId !== null ? <Pencil size={17} /> : <Plus size={18} />}
                {submitting
                  ? t("common.saving")
                  : editingId !== null
                    ? t("transactions.saveChanges")
                    : t("transactions.saveTransaction")}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* RECEIPT SCANNER MODAL */}
      {showScanModal && (
        <div
          className="tek-modal-overlay"
          onClick={() => !scanLoading && setShowScanModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-label">
                  {t("transactions.receipt.eyebrow")}
                </span>
                <h2>{t("transactions.receipt.title")}</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !scanLoading && setShowScanModal(false)}
                aria-label={t("a11y.close")}
                disabled={scanLoading}
              >
                <X size={20} />
              </button>
            </div>

            <p className="bento-modal-desc">
              {t("transactions.receipt.description")}
            </p>

            {scanError && <p className="tek-form-error">{scanError}</p>}

            <input
              ref={receiptInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleReceiptFileChange}
              style={{ display: "none" }}
            />

            <button
              type="button"
              className="bento-dropzone"
              onClick={() => receiptInputRef.current?.click()}
              disabled={scanLoading}
            >
              {scanPreview ? (
                <img
                  src={scanPreview}
                  alt={t("transactions.receipt.previewAlt")}
                  className="bento-scan-preview"
                />
              ) : (
                <ScanLine size={32} />
              )}
              <strong>
                {scanLoading
                  ? t("transactions.receipt.analyzing")
                  : t("transactions.receipt.clickToUpload")}
              </strong>
              <span>{t("transactions.receipt.fileLimitHint")}</span>
            </button>
          </div>
        </div>
      )}

      {/* SMART BANK CSV IMPORT MODAL */}
      {showCsvModal && (
        <div
          className="tek-modal-overlay"
          onClick={() => !csvImporting && setShowCsvModal(false)}
        >
          <div className="tek-modal bento-modal-wide" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-label">
                  {t("transactions.csv.eyebrow")}
                </span>
                <h2>{t("transactions.csv.title")}</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !csvImporting && setShowCsvModal(false)}
                aria-label={t("a11y.close")}
                disabled={csvImporting}
              >
                <X size={20} />
              </button>
            </div>

            <div className="bento-csv-top-bar">
              <p className="bento-modal-desc">
                {t("transactions.csv.description")}
              </p>
              <button
                type="button"
                className="bento-small-pill-btn"
                onClick={handleDownloadSampleCsv}
              >
                <Download size={13} /> {t("transactions.csv.sampleButton")}
              </button>
            </div>

            {csvError && <p className="tek-form-error">{csvError}</p>}

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              style={{ display: "none" }}
            />

            <button
              type="button"
              className="bento-dropzone compact"
              onClick={() => csvInputRef.current?.click()}
              disabled={csvImporting}
            >
              <FileSpreadsheet size={26} />
              <strong>
                {csvFileName
                  ? t("transactions.csv.selectedFile", { name: csvFileName })
                  : t("transactions.csv.chooseFile")}
              </strong>
              <span>{t("transactions.csv.maxRowsHint")}</span>
            </button>

            {csvPreviewRows.length > 0 && (
              <div className="bento-csv-preview">
                <div className="bento-csv-preview-head">
                  <CheckCircle2 size={15} />
                  <span>
                    {csvPreviewRows.length === 1
                      ? t("transactions.csv.readyToImportSingular")
                      : t("transactions.csv.readyToImport", {
                          count: csvPreviewRows.length,
                        })}
                  </span>
                </div>

                <div className="bento-csv-table">
                  {csvPreviewRows.slice(0, 6).map((row, idx) => (
                    <div key={`${row.title}-${idx}`} className="bento-csv-row">
                      <span className="bento-csv-date">{row.date}</span>
                      <strong className="bento-csv-title">{row.title}</strong>
                      <span className="bento-csv-cat">
                        {translateCategory(row.category, t)}
                      </span>
                      <span className={`bento-csv-amt ll-tabular ${row.type}`}>
                        {row.type === "income" ? "+" : "-"}
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  ))}
                  {csvPreviewRows.length > 6 && (
                    <div className="bento-csv-more">
                      {t("transactions.csv.moreRows", {
                        count: csvPreviewRows.length - 6,
                      })}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  className="tek-add-button tek-submit-button"
                  onClick={handleConfirmCsvImport}
                  disabled={csvImporting}
                >
                  <Upload size={16} />
                  {csvImporting
                    ? t("transactions.csv.importing")
                    : t("transactions.csv.importConfirm", {
                        count: csvPreviewRows.length,
                      })}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title={t("transactions.confirmDeleteTitle")}
        message={t("transactions.deleteMessageSimple", {
          title: pendingDelete?.title || t("transactions.thisTransaction"),
        })}
        confirmLabel={t("common.delete")}
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Transactions;
