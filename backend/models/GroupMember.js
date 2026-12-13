const mongoose = require("mongoose");

const groupMemberSchema = new mongoose.Schema({
  user_id: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  group_id: { type: mongoose.Schema.Types.ObjectId, ref: "SplitGroup", index: true },
  name: { type: String, required: true, trim: true, maxlength: 100 },
  avatar_color: { type: String, default: "#ff5226" },
  created_at: { type: Date, default: Date.now },
});

groupMemberSchema.index({ user_id: 1, group_id: 1 });

module.exports = mongoose.model("GroupMember", groupMemberSchema);
