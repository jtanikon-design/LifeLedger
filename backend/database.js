const { DatabaseSync } = require("node:sqlite");
const path = require("path");

const dbPath = path.join(__dirname, "lifeledger.db");

let rawDb;
try {
  rawDb = new DatabaseSync(dbPath);
} catch {
  rawDb = new DatabaseSync(":memory:");
}

function normalizeSqliteError(error) {
  if (
    error &&
    typeof error.message === "string" &&
    error.message.includes("UNIQUE constraint failed")
  ) {
    error.code = "SQLITE_CONSTRAINT_UNIQUE";
  }
  return error;
}

function sanitizeParams(args) {
  return args.map((value) => (value === undefined ? null : value));
}

const db = {
  pragma(statement) {
    rawDb.exec(`PRAGMA ${statement};`);
  },
  exec(sql) {
    return rawDb.exec(sql);
  },
  prepare(sql) {
    const stmt = rawDb.prepare(sql);
    return {
      get(...args) {
        try {
          return stmt.get(...sanitizeParams(args));
        } catch (error) {
          throw normalizeSqliteError(error);
        }
      },
      all(...args) {
        try {
          return stmt.all(...sanitizeParams(args));
        } catch (error) {
          throw normalizeSqliteError(error);
        }
      },
      run(...args) {
        try {
          const result = stmt.run(...sanitizeParams(args));
          return {
            changes: Number(result.changes ?? 0),
            lastInsertRowid: Number(result.lastInsertRowid ?? 0),
          };
        } catch (error) {
          throw normalizeSqliteError(error);
        }
      },
    };
  },
  transaction(fn) {
    return (...args) => {
      rawDb.exec("BEGIN");
      try {
        const result = fn(...args);
        rawDb.exec("COMMIT");
        return result;
      } catch (error) {
        try {
          rawDb.exec("ROLLBACK");
        } catch {
          // Ignore rollback errors if no active transaction
        }
        throw normalizeSqliteError(error);
      }
    };
  },
};

db.pragma("foreign_keys = ON");

// USERS TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// TRANSACTIONS TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    type TEXT NOT NULL,
    category TEXT,
    date TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// BUDGETS TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS budgets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT,
    limit_amount REAL NOT NULL,
    spent REAL DEFAULT 0
  );
`);

// GOALS TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS goals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    target REAL NOT NULL,
    saved REAL DEFAULT 0,
    deadline TEXT,
    color TEXT
  );
`);

// PROFILES TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS profiles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// PREFERENCES TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    currency TEXT DEFAULT 'INR',
    theme TEXT DEFAULT 'dark',
    notifications INTEGER DEFAULT 1,
    budget_alerts INTEGER DEFAULT 1,
    goal_alerts INTEGER DEFAULT 1,
    weekly_report INTEGER DEFAULT 0
  );
`);

// FINANCIAL HEALTH HISTORY TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS financial_health_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    month TEXT NOT NULL,
    score INTEGER NOT NULL,
    savings_score INTEGER NOT NULL,
    cash_flow_score INTEGER NOT NULL,
    budget_score INTEGER NOT NULL,
    discipline_score INTEGER NOT NULL,
    monthly_income REAL DEFAULT 0,
    monthly_expenses REAL DEFAULT 0,
    savings_rate REAL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, month)
  );
`);


// ATOMIC USER OWNERSHIP MIGRATIONS
const migrateOwnership = db.transaction(() => {
  const firstUser = db.prepare(
    "SELECT id FROM users ORDER BY id ASC LIMIT 1"
  ).get();

  function addUserOwnership(tableName) {
    const columns = db.prepare(
      `PRAGMA table_info(${tableName})`
    ).all();

    if (!columns.some((column) => column.name === "user_id")) {
      db.exec(`
        ALTER TABLE ${tableName}
        ADD COLUMN user_id INTEGER REFERENCES users(id)
      `);
    }

    // Assign unowned existing records to the first account.
    // Never change records that already have an owner.
    if (firstUser) {
      db.prepare(`
        UPDATE ${tableName}
        SET user_id = ?
        WHERE user_id IS NULL
      `).run(firstUser.id);
    }
  }

  // Migrate all user-owned tables
  addUserOwnership("transactions");
  addUserOwnership("budgets");
  addUserOwnership("goals");
  addUserOwnership("profiles");
  addUserOwnership("preferences");

  // Ensure goals table supports persistent categories
  const goalColumns = db.prepare("PRAGMA table_info(goals)").all();
  if (!goalColumns.some((column) => column.name === "category")) {
    db.exec(`
      ALTER TABLE goals
      ADD COLUMN category TEXT DEFAULT 'Savings'
    `);
  }

  // Ensure preferences table supports lifestyle_mode, curated_profile, and survey_completed
  const prefColumns = db.prepare("PRAGMA table_info(preferences)").all();
  if (!prefColumns.some((column) => column.name === "lifestyle_mode")) {
    db.exec(`
      ALTER TABLE preferences
      ADD COLUMN lifestyle_mode TEXT DEFAULT 'individual'
    `);
  }
  if (!prefColumns.some((column) => column.name === "curated_profile")) {
    db.exec(`
      ALTER TABLE preferences
      ADD COLUMN curated_profile TEXT
    `);
  }
  if (!prefColumns.some((column) => column.name === "survey_completed")) {
    db.exec(`
      ALTER TABLE preferences
      ADD COLUMN survey_completed INTEGER DEFAULT 0
    `);
  }

  // User-specific indexes
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_transactions_user_id
    ON transactions(user_id);

    CREATE INDEX IF NOT EXISTS idx_budgets_user_id
    ON budgets(user_id);

    CREATE INDEX IF NOT EXISTS idx_goals_user_id
    ON goals(user_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_user_id
    ON profiles(user_id);

    CREATE UNIQUE INDEX IF NOT EXISTS idx_preferences_user_id
    ON preferences(user_id);

    CREATE INDEX IF NOT EXISTS idx_financial_health_history_user_id
    ON financial_health_history(user_id);
  `);
});

// Run all migrations as one transaction
migrateOwnership();

// APP CONFIG TABLE (stores runtime-generated config such as persistent JWT secret)
db.exec(`
  CREATE TABLE IF NOT EXISTS app_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

// GROUP SPLIT MEMBERS TABLE (for Family & Bachelorette shared splits)
db.exec(`
  CREATE TABLE IF NOT EXISTS group_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    name TEXT NOT NULL,
    avatar_color TEXT DEFAULT '#ff5226',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_group_members_user_id
  ON group_members(user_id);
`);

// GROUP SPLIT EXPENSES TABLE
db.exec(`
  CREATE TABLE IF NOT EXISTS group_expenses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id),
    title TEXT NOT NULL,
    amount REAL NOT NULL,
    paid_by_member_id INTEGER NOT NULL REFERENCES group_members(id) ON DELETE CASCADE,
    split_member_ids TEXT NOT NULL,
    category TEXT DEFAULT 'Shared',
    date TEXT NOT NULL,
    is_settlement INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_group_expenses_user_id
  ON group_expenses(user_id);
`);

db.getOrCreateConfig = function getOrCreateConfig(key, generatorFn) {
  const existing = db.prepare("SELECT value FROM app_config WHERE key = ?").get(key);
  if (existing && existing.value) {
    return existing.value;
  }
  const value = generatorFn();
  db.prepare(
    "INSERT OR IGNORE INTO app_config (key, value) VALUES (?, ?)"
  ).run(key, value);
  const saved = db.prepare("SELECT value FROM app_config WHERE key = ?").get(key);
  return saved ? saved.value : value;
};

console.log("USER OWNERSHIP MIGRATIONS COMPLETED");
console.log("LIFELEDGER DATABASE CONNECTED");
console.log("USER AUTHENTICATION TABLE READY");
console.log("TRANSACTION OWNERSHIP MIGRATION READY");
console.log("BUDGET OWNERSHIP MIGRATION READY");
console.log("GOAL OWNERSHIP MIGRATION READY");
console.log("PROFILE OWNERSHIP MIGRATION READY");
console.log("PREFERENCES OWNERSHIP MIGRATION READY");

module.exports = db;
