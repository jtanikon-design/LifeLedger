const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const AppConfig = require("./models/AppConfig");

mongoose.set("bufferCommands", false);

async function connectDatabase() {
  const isProduction = process.env.NODE_ENV === "production" || process.env.STRICT_DB === "true";
  let mongoUri = (process.env.MONGODB_URI || "").trim();

  if (!mongoUri && isProduction) {
    const errorMsg = "FATAL: MONGODB_URI environment variable is missing or empty in production.";
    console.error(errorMsg);
    throw new Error(errorMsg);
  }

  try {
    let usingMemoryServer = false;
    if (!mongoUri) {
      if (isProduction) {
        throw new Error("MONGODB_URI is required in production.");
      }
      console.log("No MONGODB_URI provided. Starting local MongoMemoryServer for development/preview...");
      const mongoServer = await MongoMemoryServer.create();
      mongoUri = mongoServer.getUri();
      usingMemoryServer = true;
    }

    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
      ...(usingMemoryServer ? { retryWrites: false } : {}),
    });
    console.log("LifeLedger connected to MongoDB successfully");
  } catch (error) {
    if (isProduction) {
      console.error("MongoDB Atlas connection error:", error.message);
      console.error("FATAL: Strict mode enabled in production. Terminating startup.");
      throw error;
    } else {
      try {
        const mongoServer = await MongoMemoryServer.create();
        const fallbackUri = mongoServer.getUri();
        await mongoose.connect(fallbackUri, {
          serverSelectionTimeoutMS: 5000,
          retryWrites: false,
        });
        console.log("LifeLedger connected to local MongoMemoryServer successfully");
      } catch (fallbackError) {
        console.error("Fallback MongoMemoryServer connection error:", fallbackError.message);
        throw fallbackError;
      }
    }
  }
}

async function getOrCreateConfig(key, generatorFn) {
  let config = await AppConfig.findOne({ key });
  if (config && config.value) {
    return config.value;
  }
  const value = generatorFn();
  try {
    const created = await AppConfig.findOneAndUpdate(
      { key },
      { $setOnInsert: { value } },
      { upsert: true, new: true }
    );
    if (!created || !created.value) {
      throw new Error(`Failed to persist or retrieve configuration for key: ${key}`);
    }
    return created.value;
  } catch (err) {
    if (err.code === 11000) {
      const existing = await AppConfig.findOne({ key });
      if (existing && existing.value) {
        return existing.value;
      }
      throw new Error(`Duplicate key error encountered for ${key}, but existing configuration could not be retrieved.`);
    }
    throw err;
  }
}

module.exports = {
  connectDatabase,
  getOrCreateConfig,
  mongoose,
};
