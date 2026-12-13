const mongoose = require("mongoose");

const goalSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  target: { type: Number, required: true },
  saved: { type: Number, default: 0 },
  deadline: { type: String },
  color: { type: String, default: "#10d990" },
  category: { type: String, default: "Savings", trim: true, maxlength: 100 },
});

goalSchema.index({ user_id: 1 });

module.exports = mongoose.model("Goal", goalSchema);
