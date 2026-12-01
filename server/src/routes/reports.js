const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const { BORROW_SELECT } = require("../utils/borrowQuery");

const router = express.Router();
router.use(authenticate, authorize("admin", "librarian"));

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// GET: borrowing report with date range and status filter
router.get("/borrowings", async (req, res) => {
  try {
    const { from, to, status } = req.query;
    if ((from && !DATE_PATTERN.test(from)) || (to && !DATE_PATTERN.test(to))) {
      return res.status(400).json({ message: "Dates must use the format YYYY-MM-DD." });
    }

    let sql = `SELECT * FROM (${BORROW_SELECT}) t WHERE 1 = 1`;
    const params = [];
    if (from) { sql += " AND DATE(t.borrowed_at) >= ?"; params.push(from); }
    if (to) { sql += " AND DATE(t.borrowed_at) <= ?"; params.push(to); }
    if (status) { sql += " AND t.status = ?"; params.push(status); }
    sql += " ORDER BY t.borrowed_at DESC";

    const [rows] = await db.query(sql, params);
    const summary = {
      total: rows.length,
      returned: rows.filter((r) => r.status === "returned").length,
      overdue: rows.filter((r) => r.status === "overdue").length,
      totalFines: rows.reduce((sum, r) => sum + Number(r.fine), 0)
    };

    await logAudit(
      req.user.id, "GENERATE_REPORT", "Report", null,
      `Borrowing report ${from || "start"} to ${to || "today"}${status ? `, ${status}` : ""}`
    );
    res.json({ summary, rows });
  } catch (error) {
    console.error("Error generating report:", error);
    res.status(500).json({ message: "Failed to generate report" });
  }
});

module.exports = router;