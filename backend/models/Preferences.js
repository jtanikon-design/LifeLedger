const mongoose = require("mongoose");

const preferencesSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  currency: { type: String, default: "INR" },
  theme: { type: String, default: "dark" },
  lifestyle_mode: { type: String, default: "individual" },
  notifications: { type: Boolean, default: true },
  budget_alerts: { type: Boolean, default: true },
  goal_alerts: { type: Boolean, default: true },
  weekly_report: { type: Boolean, default: false },
  curated_profile: { type: mongoose.Schema.Types.Mixed, default: null },
  survey_completed: { type: Boolean, default: false },
  language: { type: String, default: "en-IN", enum: ["en-IN", "te-IN", "hi-IN"] },
});

preferencesSchema.index({ user_id: 1 }, { unique: true });

module.exports = mongoose.model("Preferences", preferencesSchema);
