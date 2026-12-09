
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

// Verify JWT configuration
if (!process.env.JWT_SECRET) {
  throw new Error("JWT_SECRET is missing from the .env file");
}

// Basic server protection
app.disable("x-powered-by");

// Restrict frontend access
app.use(cors({
  origin: "http://localhost:5173",
  methods: ["GET", "POST", "PUT", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// Limit incoming request sizes
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({
  extended: true,
  limit: "10kb",
}));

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

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/financial-health", require("./routes/financialHealth"));

// Handle unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`LifeLedger backend running at http://localhost:${PORT}`);
  console.log("AUTHENTICATION ROUTES READY");
});
