const mongoose = require("mongoose");

const groupExpenseSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  group_id: { type: mongoose.Schema.Types.ObjectId, ref: "SplitGroup", index: true },
  title: { type: String, required: true, trim: true, maxlength: 150 },
  amount: { type: Number, required: true },
  paid_by_member_id: { type: mongoose.Schema.Types.ObjectId, ref: "GroupMember", required: true },
  split_member_ids: { type: [String], required: true },
  split_shares: { type: mongoose.Schema.Types.Mixed, default: null },
  category: { type: String, default: "Shared", trim: true, maxlength: 100 },
  date: { type: String, required: true },
  is_settlement: { type: Boolean, default: false },
  created_at: { type: Date, default: Date.now },
});

groupExpenseSchema.index({ user_id: 1, group_id: 1 });

module.exports = mongoose.model("GroupExpense", groupExpenseSchema);
