
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const db = require("./database");

const authRoutes = require("./routes/auth");
const transactionRoutes = require("./routes/transactions");
const budgetRoutes = require("./routes/budgets");
const goalRoutes = require("./routes/goals");
const settingsRoutes = require("./routes/settings");

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Check JWT configuration
if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from the .env file");
}

// Home route
app.get("/", (req, res) => {
  res.json({
    message: "LIFELEDGER BACKEND ONLINE",
    status: "SYSTEM ONLINE",
  });
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "LifeLedger API is running",
  });
});

// Database check
app.get("/api/database", (req, res) => {
  try {
    const tables = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    `).all();

    res.json({
      success: true,
      message: "LifeLedger database connected",
      tables: tables.map((table) => table.name),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/settings", settingsRoutes);

app.listen(PORT, () => {
  console.log(`LifeLedger backend running at http://localhost:${PORT}`);
  console.log("AUTHENTICATION ROUTES READY");
});
