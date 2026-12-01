const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { BORROW_SELECT } = require("../utils/borrowQuery");

const router = express.Router();
router.use(authenticate, authorize("admin", "librarian"));

router.get("/stats", async (req, res) => {
  try {
    const [[totals]] = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM books) AS titles,
        (SELECT COALESCE(SUM(total_copies), 0) FROM books) AS copies,
        (SELECT COUNT(*) FROM users WHERE role = 'borrower') AS borrowers,
        (SELECT COUNT(*) FROM borrowings WHERE returned_at IS NULL) AS active_loans,
        (SELECT COUNT(*) FROM borrowings WHERE returned_at IS NULL AND due_date < CURDATE()) AS overdue,
        (SELECT COUNT(*) FROM reservations WHERE status = 'active') AS active_reservations`);

    const [[fines]] = await db.query(
      `SELECT COALESCE(SUM(fine), 0) AS unpaid
       FROM (${BORROW_SELECT}) t WHERE t.fine > 0 AND t.fine_paid = 0`
    );

    const [trendRows] = await db.query(`
      SELECT DATE_FORMAT(borrowed_at, '%Y-%m') AS month, COUNT(*) AS total
      FROM borrowings
      WHERE borrowed_at >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 5 MONTH), '%Y-%m-01')
      GROUP BY month ORDER BY month`);

    // CHANGED: always return the last 6 months, with 0 for months that had no borrowings
    const byMonth = Object.fromEntries(trendRows.map((r) => [r.month, Number(r.total)]));
    const now = new Date();
    const trend = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      trend.push({ month, total: byMonth[month] || 0 });
    }

    const [topBooks] = await db.query(`
      SELECT b.title, COUNT(*) AS total
      FROM borrowings br JOIN books b ON b.id = br.book_id
      GROUP BY b.id, b.title ORDER BY total DESC LIMIT 5`);

    const [byCategory] = await db.query(`
      SELECT c.name, COUNT(*) AS total
      FROM borrowings br
      JOIN books b ON b.id = br.book_id
      JOIN categories c ON c.id = b.category_id
      GROUP BY c.id, c.name ORDER BY total DESC`);

    res.json({
      totals: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, Number(v)])),
      unpaidFines: Number(fines.unpaid),
      trend,
      topBooks,
      byCategory
    });
  } catch (error) {
    console.error("Error loading dashboard:", error);
    res.status(500).json({ message: "Failed to load dashboard" });
  }
});

module.exports = router;
