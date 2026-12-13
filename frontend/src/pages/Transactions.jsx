import { useMemo, useRef, useState } from "react";
import { useFinance } from "../context/FinanceContext";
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
} from "lucide-react";

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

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

function parseBankCsvText(text, fallbackCategory = "Other") {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { rows: [], error: "CSV must include a header row and at least one transaction row." };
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
      error: "Could not detect Description or Amount columns. Try downloading the sample CSV format.",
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
    return { rows: [], error: "No valid transactions with positive amounts found in this CSV." };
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
    lifestyleConfig,
    showToast,
  } = useFinance();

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
  });

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [formError, setFormError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // AI Receipt Scanner Modal state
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

  // Natural-Language / Bank-SMS Smart Entry state
  const [smartText, setSmartText] = useState("");
  const [smartParsing, setSmartParsing] = useState(false);
  const [smartError, setSmartError] = useState("");

  const [form, setForm] = useState(makeDefaultForm);

  const availableCategories = useMemo(() => {
    const list = [...lifestyleConfig.transactionCategories];
    if (form.category && !list.includes(form.category)) {
      list.unshift(form.category);
    }
    return list;
  }, [lifestyleConfig.transactionCategories, form.category]);

  const filteredTransactions = useMemo(() => {
    return transactions
      .filter((item) => {
        const title = String(item.title || "").toLowerCase();
        const category = String(item.category || "").toLowerCase();
        const query = search.toLowerCase();

        const matchesSearch =
          title.includes(query) || category.includes(query);

        const matchesFilter =
          filter === "all" || item.type === filter;

        return matchesSearch && matchesFilter;
      })
      .sort((a, b) => new Date(b.date) - new Date(a.date));
  }, [transactions, search, filter]);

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
      setFormError("Please enter a valid description, positive amount, and date.");
      return;
    }

    const payload = {
      title: form.title.trim(),
      category: form.category,
      amount: numericAmount,
      type: form.type,
      date: form.date,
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
      setScanError("Image is larger than 5 MB. Please pick a smaller receipt photo.");
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result || "");
      setScanPreview(dataUrl);
      setScanLoading(true);
      try {
        const res = await API.post("/ai/scan-receipt", {
          imageBase64: dataUrl,
          mimeType: file.type || "image/jpeg",
          categories: lifestyleConfig.transactionCategories,
        });

        const extracted = res.data?.extracted;
        if (!extracted) {
          throw new Error("Could not extract receipt fields.");
        }

        setEditingId(null);
        setForm({
          title: extracted.title || "Scanned Receipt",
          amount: extracted.amount ? String(extracted.amount) : "",
          category: extracted.category || defaultCategory,
          type: extracted.type === "income" ? "income" : "expense",
          date: extracted.date || new Date().toISOString().slice(0, 10),
        });
        setScanSummaryNote(extracted.itemsSummary || "Auto-filled from receipt photo.");
        setShowScanModal(false);
        setScanPreview("");
        setShowModal(true);
        showToast("Receipt scanned! Review and save your transaction.", "success");
      } catch (err) {
        setScanError(
          err.response?.data?.message ||
            err.message ||
            "Could not scan receipt image."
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
      const { rows, error } = parseBankCsvText(text, defaultCategory);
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
      showToast("No transactions to export.", "info");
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
    showToast(`Exported ${filteredTransactions.length} transactions to CSV.`, "success");
  };

  const handleSmartTextParse = async (e) => {
    e.preventDefault();
    const cleaned = smartText.trim();
    if (!cleaned || smartParsing) return;

    setSmartError("");
    setSmartParsing(true);
    try {
      const res = await API.post("/ai/parse-text", {
        text: cleaned,
        categories: lifestyleConfig.transactionCategories,
      });

      if (res.data?.success && res.data.extracted) {
        const ext = res.data.extracted;
        setEditingId(null);
        setFormError("");
        setScanSummaryNote(ext.note || "Parsed from natural language.");
        setForm({
          title: ext.title || "",
          amount: ext.amount !== "" ? String(ext.amount) : "",
          type: ext.type === "income" ? "income" : "expense",
          category: ext.category || defaultCategory,
          date: ext.date || new Date().toISOString().slice(0, 10),
        });
        setSmartText("");
        setShowModal(true);
        showToast("Smart entry parsed — review and confirm.", "success");
      } else {
        setSmartError(res.data?.message || "Could not parse that text.");
      }
    } catch (err) {
      setSmartError(
        err.response?.data?.message ||
          "Could not parse text right now. Please try again."
      );
    } finally {
      setSmartParsing(false);
    }
  };

  return (
    <AppShell
      activePage="Transactions"
      eyebrow={`${lifestyleConfig.label.toUpperCase()} LEDGER`}
      title="Transactions"
      subtitle="Track inflows, scan receipts with AI, or import & export bank CSV statements."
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
            <ScanLine size={16} /> Scan Receipt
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
            <Upload size={16} /> Import CSV
          </button>

          <button
            className="bento-tool-btn"
            type="button"
            onClick={handleExportCsv}
          >
            <Download size={16} /> Export
          </button>

          <button className="tek-add-button" type="button" onClick={openAddModal}>
            <Plus size={18} /> Add Transaction
          </button>
        </div>
      }
    >
      <section className="tek-stats-grid">
        <div className="tek-stat-card bento-3d-card bento-stagger-1">
          <div className="tek-stat-top">
            <span className="tek-stat-icon income"><TrendingUp size={19} /></span>
            <span className="tek-stat-change">INFLOW</span>
          </div>
          <span className="tek-stat-label">TOTAL INCOME</span>
          <h2 className="ll-tabular">{formatCurrency(totalIncome || 0)}</h2>
          <div className="tek-stat-foot">All recorded inflows</div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-2">
          <div className="tek-stat-top">
            <span className="tek-stat-icon expense"><TrendingDown size={19} /></span>
            <span className="tek-stat-change">OUTFLOW</span>
          </div>
          <span className="tek-stat-label">TOTAL EXPENSES</span>
          <h2 className="ll-tabular">{formatCurrency(totalExpenses || 0)}</h2>
          <div className="tek-stat-foot">All recorded expenses</div>
        </div>

        <div className="tek-stat-card bento-3d-card bento-stagger-3">
          <div className="tek-stat-top">
            <span className="tek-stat-icon"><Receipt size={19} /></span>
            <span className="tek-stat-change">RECORDED</span>
          </div>
          <span className="tek-stat-label">TOTAL RECORDS</span>
          <h2 className="ll-tabular">{transactions.length}</h2>
          <div className="tek-stat-foot">Saved entries</div>
        </div>
      </section>

      {/* NATURAL-LANGUAGE / BANK-SMS SMART QUICK-ADD BAR */}
      <section className="bento-smart-entry-bar">
        <form onSubmit={handleSmartTextParse} className="bento-smart-entry-form">
          <span className="bento-smart-entry-icon" aria-hidden="true">
            <Sparkles size={16} />
          </span>
          <input
            type="text"
            placeholder='Smart Add: type "Paid 18.50 for Uber yesterday" or paste a bank SMS...'
            value={smartText}
            onChange={(e) => {
              setSmartText(e.target.value);
              if (smartError) setSmartError("");
            }}
            disabled={smartParsing}
            maxLength={500}
          />
          <button
            type="submit"
            className="bento-accent-btn bento-smart-entry-btn"
            disabled={smartParsing || !smartText.trim()}
          >
            {smartParsing ? "Parsing..." : "Smart Fill"}
          </button>
        </form>
        {smartError && <p className="bento-smart-entry-error">{smartError}</p>}
      </section>

      <section className="tek-panel tek-inventory-panel bento-3d-card bento-stagger-4">
        <div className="tek-section-heading">
          <div>
            <span className="tek-section-label">ACTIVITY HISTORY</span>
            <h3>Transaction Ledger</h3>
          </div>
          <span className="tek-record-count">
            {filteredTransactions.length} RECORDS FOUND
          </span>
        </div>

        <div className="tek-transaction-toolbar">
          <div className="tek-search-box">
            <Search size={18} />
            <input
              type="text"
              placeholder="Search transactions or categories..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <div className="tek-filter-control">
            <Filter size={16} />
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All records</option>
              <option value="income">Income only</option>
              <option value="expense">Expenses only</option>
            </select>
            <ChevronDown size={15} />
          </div>
        </div>

        <div className="tek-inventory-table">
          <div className="tek-inventory-header">
            <span>DESCRIPTION</span>
            <span>CATEGORY</span>
            <span>DATE</span>
            <span>AMOUNT</span>
            <span>ACTION</span>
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
                    <span>
                      {item.type === "income" ? "INFLOW" : "EXPENSE"}
                    </span>
                  </div>
                </div>

                <span className="tek-category-tag">{item.category}</span>

                <span className="tek-inventory-date">
                  <CalendarDays size={14} /> {formatDate(item.date)}
                </span>

                <strong className={`tek-inventory-amount ll-tabular ${item.type}`}>
                  {item.type === "income" ? "+" : "-"}
                  {formatCurrency(item.amount)}
                </strong>

                <div className="tek-row-actions">
                  <button
                    type="button"
                    className="tek-edit-button"
                    title="Edit transaction"
                    aria-label={`Edit ${item.title}`}
                    onClick={() => openEditModal(item)}
                  >
                    <Pencil size={15} />
                  </button>

                  <button
                    type="button"
                    className="tek-delete-button"
                    title="Delete transaction"
                    aria-label={`Delete ${item.title}`}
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
              <h3>No records found</h3>
              <p>Try another search, scan a receipt, or import a bank CSV.</p>
            </div>
          )}
        </div>

        <div className="tek-database-footer">
          <span>Transaction summary</span>
          <span>
            Showing {filteredTransactions.length} of {transactions.length} records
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
                  {editingId !== null ? "EDIT ENTRY" : "NEW ENTRY"}
                </span>
                <h2>{editingId !== null ? "Edit transaction" : "Add transaction"}</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !submitting && setShowModal(false)}
                aria-label="Close"
                disabled={submitting}
              >
                <X size={20} />
              </button>
            </div>

            {scanSummaryNote && (
              <div className="bento-ai-banner">
                <Sparkles size={15} />
                <span>
                  <strong>AI Extracted:</strong> {scanSummaryNote}
                </span>
              </div>
            )}

            <form onSubmit={handleSubmitTransaction}>
              {formError && <p className="tek-form-error">{formError}</p>}

              <label>Transaction name</label>
              <input
                required
                type="text"
                placeholder="e.g. Monthly groceries or Villa deposit"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                disabled={submitting}
              />

              <label>Transaction type</label>
              <div className="tek-type-selector">
                <button
                  type="button"
                  className={form.type === "income" ? "selected income" : ""}
                  onClick={() => setForm({ ...form, type: "income" })}
                  disabled={submitting}
                >
                  <TrendingUp size={17} /> Income
                </button>
                <button
                  type="button"
                  className={form.type === "expense" ? "selected expense" : ""}
                  onClick={() => setForm({ ...form, type: "expense" })}
                  disabled={submitting}
                >
                  <TrendingDown size={17} /> Expense
                </button>
              </div>

              <label>Amount ({currency || "INR"})</label>
              <input
                required
                min="0.01"
                step="any"
                type="number"
                placeholder="Enter amount"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                disabled={submitting}
              />

              <label>Category ({lifestyleConfig.label})</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                disabled={submitting}
              >
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <label>Date</label>
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                disabled={submitting}
              />

              <button
                type="submit"
                className="tek-add-button tek-submit-button"
                disabled={submitting}
              >
                {editingId !== null ? <Pencil size={17} /> : <Plus size={18} />}
                {submitting
                  ? "Saving..."
                  : editingId !== null
                    ? "Save changes"
                    : "Save transaction"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* AI RECEIPT SCANNER MODAL */}
      {showScanModal && (
        <div
          className="tek-modal-overlay"
          onClick={() => !scanLoading && setShowScanModal(false)}
        >
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-label">GEMINI VISION</span>
                <h2>AI Receipt Scanner</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !scanLoading && setShowScanModal(false)}
                aria-label="Close"
                disabled={scanLoading}
              >
                <X size={20} />
              </button>
            </div>

            <p className="bento-modal-desc">
              Upload a photo of any receipt or invoice. AI automatically extracts the merchant, grand total, date, and best category.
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
                  alt="Receipt preview"
                  className="bento-scan-preview"
                />
              ) : (
                <ScanLine size={32} />
              )}
              <strong>
                {scanLoading
                  ? "Analyzing receipt with Gemini Vision..."
                  : "Click to upload receipt photo"}
              </strong>
              <span>PNG, JPG, or WEBP up to 5 MB</span>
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
                <span className="tek-section-label">BULK IMPORT</span>
                <h2>Smart Bank CSV Import</h2>
              </div>
              <button
                type="button"
                className="tek-modal-close"
                onClick={() => !csvImporting && setShowCsvModal(false)}
                aria-label="Close"
                disabled={csvImporting}
              >
                <X size={20} />
              </button>
            </div>

            <div className="bento-csv-top-bar">
              <p className="bento-modal-desc">
                Auto-detects Date, Description, Amount/Debit/Credit, Type &amp; Category columns and skips exact duplicates.
              </p>
              <button
                type="button"
                className="bento-small-pill-btn"
                onClick={handleDownloadSampleCsv}
              >
                <Download size={13} /> Sample CSV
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
                  ? `Selected: ${csvFileName}`
                  : "Choose a .CSV bank statement"}
              </strong>
              <span>Up to 250 transactions per upload</span>
            </button>

            {csvPreviewRows.length > 0 && (
              <div className="bento-csv-preview">
                <div className="bento-csv-preview-head">
                  <CheckCircle2 size={15} />
                  <span>
                    Ready to import <strong>{csvPreviewRows.length}</strong> transaction
                    {csvPreviewRows.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="bento-csv-table">
                  {csvPreviewRows.slice(0, 6).map((row, idx) => (
                    <div key={`${row.title}-${idx}`} className="bento-csv-row">
                      <span className="bento-csv-date">{row.date}</span>
                      <strong className="bento-csv-title">{row.title}</strong>
                      <span className="bento-csv-cat">{row.category}</span>
                      <span className={`bento-csv-amt ll-tabular ${row.type}`}>
                        {row.type === "income" ? "+" : "-"}
                        {formatCurrency(row.amount)}
                      </span>
                    </div>
                  ))}
                  {csvPreviewRows.length > 6 && (
                    <div className="bento-csv-more">
                      + {csvPreviewRows.length - 6} more rows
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
                    ? "Importing..."
                    : `Import ${csvPreviewRows.length} transactions`}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(pendingDelete)}
        title="Delete Transaction"
        message={`Permanently delete "${pendingDelete?.title || "this transaction"}"?`}
        confirmLabel="Delete"
        danger
        loading={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}

export default Transactions;
