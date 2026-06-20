require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const apiRouter = require("./routes/api");
const collectionsRouter = require("./routes/collections");

const app = express();
const PORT = process.env.PORT || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://localhost:27017/csfloat_tracker";

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));
app.use("/api", apiRouter);
app.use("/api", collectionsRouter);

app.get("/health", (req, res) => res.json({ status: "ok" }));

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((err) => console.error("MongoDB connection failed:", err.message));

app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
