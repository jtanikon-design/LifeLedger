const mongoose = require("mongoose");

const budgetSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  category: { type: String, default: "Other", trim: true, maxlength: 100 },
  limit_amount: { type: Number, required: true },
  spent: { type: Number, default: 0 },
});

budgetSchema.index({ user_id: 1 });

module.exports = mongoose.model("Budget", budgetSchema);
