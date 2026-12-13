const mongoose = require("mongoose");

const splitGroupSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  created_at: { type: Date, default: Date.now },
});

splitGroupSchema.index({ user_id: 1 });

module.exports = mongoose.model("SplitGroup", splitGroupSchema);
