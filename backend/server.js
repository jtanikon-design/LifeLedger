const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");
dotenv.config({ path: path.resolve(__dirname, "../.env") });
dotenv.config();

const { connectDatabase, getOrCreateConfig } = require("./database");

const authRoutes = require("./routes/auth");
const transactionRoutes = require("./routes/transactions");
const budgetRoutes = require("./routes/budgets");
const goalRoutes = require("./routes/goals");
const settingsRoutes = require("./routes/settings");
const financialHealthRoutes = require("./routes/financialHealth");
const coachRoutes = require("./routes/coach");
const splitsRoutes = require("./routes/splits");
const insightsRoutes = require("./routes/insights");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";

app.set("trust proxy", 1);
app.disable("x-powered-by");

app.use(cors({
  origin: true,
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use("/api/coach", express.json({ limit: "6mb" }));
app.use("/api/transactions/bulk", express.json({ limit: "512kb" }));

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({
  extended: true,
  limit: "16kb",
}));

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "LifeLedger API is running on MongoDB Atlas",
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/transactions", transactionRoutes);
app.use("/api/budgets", budgetRoutes);
app.use("/api/goals", goalRoutes);
app.use("/api/settings", settingsRoutes);
app.use("/api/financial-health", financialHealthRoutes);
app.use("/api/coach", coachRoutes);
app.use("/api/splits", splitsRoutes);
app.use("/api/insights", insightsRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({
    success: false,
    message: "API endpoint not found",
  });
});

const frontendDistPath = path.resolve(__dirname, "../frontend/dist");
const frontendIndexPath = path.join(frontendDistPath, "index.html");

if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith("index.html")) {
        res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
      }
    }
  }));
}

app.use((req, res) => {
  if (req.method === "GET" && fs.existsSync(frontendIndexPath)) {
    res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
    return res.sendFile(frontendIndexPath);
  }
  return res.status(404).json({
    success: false,
    message: "Endpoint not found",
  });
});

async function startServer() {
  try {
    await connectDatabase();
  } catch (error) {
    console.error("Server startup aborted: Database connection failed.");
    process.exit(1);
  }

  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = await getOrCreateConfig("jwt_secret", () =>
      crypto.randomBytes(32).toString("hex")
    );
  }

  app.listen(PORT, HOST, () => {
    console.log(`LifeLedger running at http://${HOST}:${PORT}`);
    console.log("AUTHENTICATION ROUTES READY (MONGODB ATLAS)");
  });
}

startServer();
