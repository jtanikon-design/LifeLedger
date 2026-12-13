const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const db = require("./database");

// Ensure JWT_SECRET is always available and stable across restarts
if (!process.env.JWT_SECRET) {
  process.env.JWT_SECRET = db.getOrCreateConfig("jwt_secret", () =>
    crypto.randomBytes(32).toString("hex")
  );
}

const authRoutes = require("./routes/auth");
const transactionRoutes = require("./routes/transactions");
const budgetRoutes = require("./routes/budgets");
const goalRoutes = require("./routes/goals");
const settingsRoutes = require("./routes/settings");
const financialHealthRoutes = require("./routes/financialHealth");
const aiRoutes = require("./routes/ai");
const splitsRoutes = require("./routes/splits");
const insightsRoutes = require("./routes/insights");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

// Trust reverse proxy for rate limiting behind AI Studio proxy
app.set("trust proxy", 1);

// Basic server protection
app.disable("x-powered-by");

// Allow same-origin and preview frontend requests
app.use(cors({
  origin: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

// Route-scoped higher body limit for receipt image uploads & CSV bulk imports
app.use("/api/ai", express.json({ limit: "6mb" }));
app.use("/api/transactions/bulk", express.json({ limit: "512kb" }));

// Tight default request size limit for standard JSON routes
app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({
  extended: true,
  limit: "16kb",
}));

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
app.use("/api/financial-health", financialHealthRoutes);
app.use("/api/ai", aiRoutes);
app.use("/api/splits", splitsRoutes);
app.use("/api/insights", insightsRoutes);

// Handle unknown API routes
app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

// Serve built frontend static assets
const frontendDistPath = path.resolve(__dirname, "../frontend/dist");
const frontendIndexPath = path.join(frontendDistPath, "index.html");

if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
}

// SPA fallback for client-side routes
app.use((req, res) => {
  if (req.method === "GET" && fs.existsSync(frontendIndexPath)) {
    return res.sendFile(frontendIndexPath);
  }
  return res.status(404).json({
    success: false,
    message: "Endpoint not found",
  });
});

// Start server
app.listen(PORT, HOST, () => {
  console.log(`LifeLedger running at http://${HOST}:${PORT}`);
  console.log("AUTHENTICATION ROUTES READY");
});
