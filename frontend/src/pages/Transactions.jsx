
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useFinance } from "../context/FinanceContext";

import {
  ArrowDownLeft,
  ArrowUpRight,
  Search,
  Plus,
  X,
  Wallet,
  TrendingUp,
  TrendingDown,
  Receipt,
  CalendarDays,
  Filter,
  Zap,
  ChevronDown,
  Trash2,
} from "lucide-react";

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

function Transactions() {
  const navigate = useNavigate();

  const {
    transactions = [],
    addTransaction,
    deleteTransaction,
    totalIncome,
    totalExpenses,
    formatCurrency,
    currency,
  } = useFinance();

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    title: "",
    category: "Food",
    amount: "",
    type: "expense",
    date: new Date().toISOString().slice(0, 10),
  });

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

  const handleAddTransaction = (e) => {
    e.preventDefault();

    if (
      !form.title.trim() ||
      !form.amount ||
      Number(form.amount) <= 0 ||
      !form.date
    ) {
      return;
    }

    addTransaction({
      title: form.title.trim(),
      category: form.category,
      amount: Number(form.amount),
      type: form.type,
      date: form.date,
    });

    setForm({
      title: "",
      category: "Food",
      amount: "",
      type: "expense",
      date: new Date().toISOString().slice(0, 10),
    });

    setShowModal(false);
  };

  const handleDeleteTransaction = (id) => {
    if (window.confirm("Delete this transaction permanently?")) {
      deleteTransaction(id);
    }
  };

  return (
    <div className="tek-dashboard tek-transactions">
      <aside className="tek-sidebar">
        <div className="tek-brand">
          <div className="tek-brand-icon"><Zap size={23} /></div>
          <div>
            <h2>LIFELEDGER</h2>
            <span>TEK FINANCIAL SYSTEM</span>
          </div>
        </div>

        <div className="tek-sidebar-label">COMMAND MENU</div>

        <nav className="tek-nav">
          <button className="tek-nav-item" onClick={() => navigate("/")}>
            <Wallet size={18} /> Dashboard
          </button>
          <button className="tek-nav-item active" onClick={() => navigate("/transactions")}>
            <Receipt size={18} /> Transactions
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/budgets")}>
            <Filter size={18} /> Budgets
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/analytics")}>
            <TrendingUp size={18} /> Analytics
          </button>
          <button className="tek-nav-item" onClick={() => navigate("/goals")}>
            <Zap size={18} /> Goals
          </button>
        </nav>

        <div className="tek-sidebar-bottom">
          <div className="tek-sidebar-status">
            <span className="tek-status-dot" />
            SYSTEM ONLINE
          </div>
          <p>FINANCIAL DATABASE v1.0</p>
        </div>
      </aside>

      <main className="tek-main">
        <header className="tek-header">
          <div>
            <span className="tek-section-label">SURVIVOR FINANCIAL SYSTEM</span>
            <h1>Transaction Inventory</h1>
            <p>Track every resource entering and leaving your system.</p>
          </div>

          <div className="tek-header-right">
            <span className="tek-live-label">
              <span className="tek-status-dot" /> LIVE DATABASE
            </span>
            <button className="tek-add-button" onClick={() => setShowModal(true)}>
              <Plus size={18} /> Add Transaction
            </button>
          </div>
        </header>

        <section className="tek-transaction-intro">
          <div>
            <span className="tek-section-label">ACTIVITY DATABASE / 001</span>
            <h2>Your resource history.</h2>
            <p>Every transaction recorded. Every resource accounted for.</p>
          </div>
          <div className="tek-intro-icon">
            <Receipt size={42} />
          </div>
        </section>

        <section className="tek-stats-grid">
          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon income"><TrendingUp size={19} /></span>
              <span className="tek-stat-change">INFLOW</span>
            </div>
            <span className="tek-stat-label">TOTAL INCOME</span>
            <h2>{formatCurrency(totalIncome || 0)}</h2>
            <div className="tek-stat-foot">Resources received</div>
          </div>

          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon expense"><TrendingDown size={19} /></span>
              <span className="tek-stat-change">OUTFLOW</span>
            </div>
            <span className="tek-stat-label">TOTAL EXPENSES</span>
            <h2>{formatCurrency(totalExpenses || 0)}</h2>
            <div className="tek-stat-foot">Resources consumed</div>
          </div>

          <div className="tek-stat-card">
            <div className="tek-stat-top">
              <span className="tek-stat-icon"><Receipt size={19} /></span>
              <span className="tek-stat-change">RECORDED</span>
            </div>
            <span className="tek-stat-label">TOTAL RECORDS</span>
            <h2>{transactions.length}</h2>
            <div className="tek-stat-foot">Database entries</div>
          </div>
        </section>

        <section className="tek-panel tek-inventory-panel">
          <div className="tek-section-heading">
            <div>
              <span className="tek-section-label">SYSTEM RECORDS</span>
              <h3>Transaction database</h3>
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
              <span>RESOURCE / DESCRIPTION</span>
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
                        {item.type === "income"
                          ? "RESOURCE RECEIVED"
                          : "RESOURCE USED"}
                      </span>
                    </div>
                  </div>

                  <span className="tek-category-tag">{item.category}</span>

                  <span className="tek-inventory-date">
                    <CalendarDays size={14} /> {formatDate(item.date)}
                  </span>

                  <strong className={`tek-inventory-amount ${item.type}`}>
                    {item.type === "income" ? "+" : "-"}
                    {formatCurrency(item.amount)}
                  </strong>

                  <button
                    className="tek-delete-button"
                    title="Delete transaction"
                    aria-label={`Delete ${item.title}`}
                    onClick={() => handleDeleteTransaction(item.id)}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              ))
            ) : (
              <div className="tek-empty-state">
                <Receipt size={34} />
                <h3>No records found</h3>
                <p>Try another search or add a new transaction.</p>
              </div>
            )}
          </div>

          <div className="tek-database-footer">
            <span><span className="tek-status-dot" /> DATABASE SYNCHRONIZED</span>
            <span>
              SHOWING {filteredTransactions.length} OF {transactions.length} RECORDS
            </span>
          </div>
        </section>
      </main>

      {showModal && (
        <div className="tek-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="tek-modal" onClick={(e) => e.stopPropagation()}>
            <div className="tek-modal-heading">
              <div>
                <span className="tek-section-label">DATABASE INPUT / NEW ENTRY</span>
                <h2>Add transaction</h2>
              </div>
              <button className="tek-modal-close" onClick={() => setShowModal(false)}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleAddTransaction}>
              <label>Transaction name</label>
              <input
                required
                type="text"
                placeholder="e.g. Grocery shopping"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />

              <label>Transaction type</label>
              <div className="tek-type-selector">
                <button
                  type="button"
                  className={form.type === "income" ? "selected income" : ""}
                  onClick={() => setForm({ ...form, type: "income" })}
                >
                  <TrendingUp size={17} /> Income
                </button>
                <button
                  type="button"
                  className={form.type === "expense" ? "selected expense" : ""}
                  onClick={() => setForm({ ...form, type: "expense" })}
                >
                  <TrendingDown size={17} /> Expense
                </button>
              </div>

              <label>Amount ({currency || "INR"})</label>
              <input
                required
                min="1"
                type="number"
                placeholder="Enter amount"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />

              <label>Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                <option>Food</option>
                <option>Salary</option>
                <option>Freelance</option>
                <option>Shopping</option>
                <option>Bills</option>
                <option>Entertainment</option>
                <option>Transport</option>
                <option>Investment</option>
                <option>Other</option>
              </select>

              <label>Date</label>
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />

              <button type="submit" className="tek-add-button tek-submit-button">
                <Plus size={18} /> Save transaction
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Transactions;
