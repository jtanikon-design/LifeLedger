const mongoose = require("mongoose");

const financialHealthHistorySchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  month: { type: String, required: true },
  score: { type: Number, required: true },
  savings_score: { type: Number, required: true },
  cash_flow_score: { type: Number, required: true },
  budget_score: { type: Number, required: true },
  discipline_score: { type: Number, required: true },
  monthly_income: { type: Number, default: 0 },
  monthly_expenses: { type: Number, default: 0 },
  savings_rate: { type: Number },
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

financialHealthHistorySchema.index({ user_id: 1, month: 1 }, { unique: true });

module.exports = mongoose.model("FinancialHealthHistory", financialHealthHistorySchema);
