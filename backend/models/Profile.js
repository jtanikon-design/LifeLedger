const mongoose = require("mongoose");

const profileSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, lowercase: true, trim: true },
  created_at: { type: Date, default: Date.now },
});

profileSchema.index({ user_id: 1 }, { unique: true });

module.exports = mongoose.model("Profile", profileSchema);
