const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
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
const isProduction = process.env.NODE_ENV === "production";
const isStrictDb = isProduction || process.env.STRICT_DB === "true";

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

let dbReady = false;
let dbInitError = null;
let dbInitPromise = null;

function initDatabase() {
  if (!dbInitPromise) {
    dbInitPromise = (async () => {
      await connectDatabase();
      if (!process.env.JWT_SECRET) {
        process.env.JWT_SECRET = await getOrCreateConfig("jwt_secret", () =>
          crypto.randomBytes(32).toString("hex")
        );
      }
      dbReady = true;
      dbInitError = null;
      console.log("AUTHENTICATION ROUTES READY");
    })().catch((error) => {
      dbInitError = error;
      console.error("Database initialization failed:", error.message || error);
      if (isStrictDb) {
        console.error("Server startup aborted: Database connection failed.");
        process.exit(1);
      }
      throw error;
    });
  }
  return dbInitPromise;
}

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    dbReady,
    message: dbReady
      ? "LifeLedger API is running"
      : "LifeLedger API is starting up",
  });
});

app.use("/api", async (req, res, next) => {
  if (dbReady) return next();
  try {
    await initDatabase();
    return next();
  } catch (error) {
    return res.status(503).json({
      success: false,
      message: "Database is initializing or unavailable. Please retry shortly.",
    });
  }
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

const frontendRootPath = path.resolve(__dirname, "../frontend");
const frontendDistPath = path.resolve(frontendRootPath, "dist");
const frontendIndexPath = path.join(frontendDistPath, "index.html");

function mountStaticFrontend() {
  if (fs.existsSync(frontendDistPath)) {
    app.use(express.static(frontendDistPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith("index.html")) {
          res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
        }
      },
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
}

async function startServer() {
  // Start database connection immediately in the background so port 3000 binds fast.
  initDatabase().catch(() => {});

  let viteServer = null;
  if (!isProduction) {
    try {
      const viteEntry = require.resolve("vite", {
        paths: [frontendRootPath, path.resolve(__dirname, "..")],
      });
      const { createServer: createViteServer } = await import(pathToFileURL(viteEntry).href);
      viteServer = await createViteServer({
        root: frontendRootPath,
        configFile: path.join(frontendRootPath, "vite.config.js"),
        appType: "spa",
        server: {
          middlewareMode: true,
          hmr: false,
          allowedHosts: true,
        },
      });
      app.use(viteServer.middlewares);
    } catch (error) {
      console.warn("Vite dev middleware unavailable, falling back to static dist:", error.message);
      mountStaticFrontend();
    }
  } else {
    mountStaticFrontend();
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`LifeLedger running at http://${HOST}:${PORT}`);
  });

  const shutdown = async () => {
    if (viteServer) {
      await viteServer.close().catch(() => {});
    }
    server.close(() => process.exit(0));
  };

  process.on("SIGTERM", shutdown);
  process.on("SIGINT", shutdown);
}

startServer();
