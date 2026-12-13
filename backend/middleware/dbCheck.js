const mongoose = require("mongoose");

function checkDatabaseConnection(req, res, next) {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      success: false,
      code: "DATABASE_DISCONNECTED",
      message:
        "Database not connected. Please ensure your current IP address is whitelisted in MongoDB Atlas (Network Access -> Allow Access from Anywhere 0.0.0.0/0).",
    });
  }
  next();
}

module.exports = checkDatabaseConnection;
