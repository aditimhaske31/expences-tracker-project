const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const app = express();
app.use(cors());
app.use(express.json());

mongoose.connect("mongodb://127.0.0.1:27017/expenseDB")
.then(() => console.log("MongoDB Connected"))
.catch(err => console.log(err));

app.use("/api/transactions", require("./routes/transaction"));

app.get("/api/dashboard/:userId", async (req, res) => {
  const Transaction = require("./models/Transaction");

  const data = await Transaction.find({ userId: req.params.userId });

  let income = 0, expense = 0;

  data.forEach(t => {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  });

  res.json({
    income,
    expense,
    balance: income - expense,
    savings: income - expense
  });
});

app.listen(5000, () => console.log("Server running on port 5000"));
