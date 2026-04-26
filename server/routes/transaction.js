const router = require("express").Router();
const Transaction = require("../models/Transaction");

// Add
router.post("/", async (req, res) => {
  try {
    const t = new Transaction(req.body);
    await t.save();
    res.json(t);
  } catch (error) {
    res.status(500).json({ error: "Failed to add transaction" });
  }
});

// Get all for user
router.get("/:userId", async (req, res) => {
  try {
    const data = await Transaction.find({ userId: req.params.userId }).sort({ date: -1 });
    res.json(data);
  } catch (error) {
    res.status(500).json({ error: "Failed to fetch transactions" });
  }
});

module.exports = router;
