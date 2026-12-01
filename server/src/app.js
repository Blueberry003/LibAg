require("dotenv").config();
const express = require("express");
const cors = require("cors");

const app = express();

// CHANGED: accept any localhost port (Vite moves to 5174 when 5173 is busy)
app.use(cors({ origin: /^http:\/\/(localhost|127\.0\.0\.1):\d+$/ }));
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({ message: "LibAg API is running" });
});

const { makeLookupRouter } = require("./routes/lookups");

app.use("/api/auth", require("./routes/auth"));
app.use("/api/categories", makeLookupRouter("categories", "Category"));
app.use("/api/authors", makeLookupRouter("authors", "Author"));
app.use("/api/books", require("./routes/books"));
app.use("/api/users", require("./routes/users"));
app.use("/api/borrowings", require("./routes/borrowings"));
app.use("/api/reservations", require("./routes/reservations"));
app.use("/api/dashboard", require("./routes/dashboard"));
app.use("/api/reports", require("./routes/reports"));
app.use("/api/audit-logs", require("./routes/audit"));

// CHANGED: JSON answers for unknown routes and malformed requests (was an HTML page)
app.use("/api", (req, res) => {
  res.status(404).json({ message: "Route not found." });
});
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON in request." });
  }
  console.error("Unhandled error:", err);
  res.status(500).json({ message: "Something went wrong on the server." });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
