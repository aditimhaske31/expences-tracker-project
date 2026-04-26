const mongoose = require("mongoose");

const schema = new mongoose.Schema({
  userId: String,
  type: String,
  category: String,
  amount: Number,
  date: { type: Date, default: Date.now },
  description: String // Added from original UI forms
});

module.exports = mongoose.model("Transaction", schema);
