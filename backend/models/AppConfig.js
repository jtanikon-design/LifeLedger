const mongoose = require("mongoose");

const appConfigSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  value: { type: String, required: true },
});

appConfigSchema.index({ key: 1 }, { unique: true });

module.exports = mongoose.model("AppConfig", appConfigSchema);
