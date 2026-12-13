const mongoose = require("mongoose");

const transactionSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 150 },
  amount: { type: Number, required: true },
  type: { type: String, enum: ["income", "expense"], required: true },
  category: { type: String, default: "Other", trim: true, maxlength: 100 },
  date: { type: String, required: true }, // ISO format YYYY-MM-DD
  is_recurring: { type: Boolean, default: false },
  recurrence_interval: { type: String, enum: ["none", "weekly", "monthly"], default: "none" },
  recurring_source_id: { type: mongoose.Schema.Types.ObjectId, ref: "Transaction", default: null },
  created_at: { type: Date, default: Date.now },
});

transactionSchema.index({ user_id: 1, date: -1 });

module.exports = mongoose.model("Transaction", transactionSchema);
