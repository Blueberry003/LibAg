const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");
const { BORROW_SELECT, FINE_PER_DAY } = require("../utils/borrowQuery");

const router = express.Router();
router.use(authenticate);

const LOAN_DAYS = Number(process.env.LOAN_DAYS) || 7;
const MAX_LOANS = Number(process.env.MAX_ACTIVE_LOANS) || 3;

function httpError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

// GET: borrowing history (borrowers see only their own)
router.get("/", async (req, res) => {
  try {
    let sql = `SELECT * FROM (${BORROW_SELECT}) t WHERE 1 = 1`;
    const params = [];

    if (req.user.role === "borrower") {
      sql += " AND t.user_id = ?";
      params.push(req.user.id);
    } else if (req.query.user_id) {
      sql += " AND t.user_id = ?";
      params.push(Number(req.query.user_id));
    }
    if (req.query.status) {
      sql += " AND t.status = ?";
      params.push(req.query.status);
    }
    sql += " ORDER BY t.id DESC";

    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (error) {
    console.error("Error loading borrowings:", error);
    res.status(500).json({ message: "Failed to load borrowing records" });
  }
});

// POST: borrow a book
router.post("/", authorize("admin", "librarian"), async (req, res) => {
  const bookId = Number(req.body.book_id);
  const userId = Number(req.body.user_id);
  if (!Number.isInteger(bookId) || bookId < 1 || !Number.isInteger(userId) || userId < 1) {
    return res.status(400).json({ message: "Select a book and a borrower." });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[book]] = await conn.query(
      "SELECT id, title, available_copies FROM books WHERE id = ? FOR UPDATE",
      [bookId]
    );
    if (!book) throw httpError(404, "Book not found.");
    if (book.available_copies < 1) throw httpError(409, "No copies available. You can reserve this book.");

    const [[member]] = await conn.query(
      "SELECT id, role, is_active FROM users WHERE id = ?",
      [userId]
    );
    if (!member || member.role !== "borrower") throw httpError(404, "Borrower not found.");
    if (!member.is_active) throw httpError(409, "This borrower account is deactivated.");

    const [[loans]] = await conn.query(
      `SELECT COUNT(*) AS active,
              COALESCE(SUM(due_date < CURDATE()), 0) AS overdue,
              COALESCE(SUM(book_id = ?), 0) AS same_book
       FROM borrowings WHERE user_id = ? AND returned_at IS NULL`,
      [bookId, userId]
    );
    if (Number(loans.overdue) > 0) throw httpError(409, "Borrower has an overdue book. Return it first.");
    if (Number(loans.same_book) > 0) throw httpError(409, "Borrower already has this book.");
    if (Number(loans.active) >= MAX_LOANS) throw httpError(409, `Borrower reached the limit of ${MAX_LOANS} books.`);

    // Respect the reservation queue
    const [[queue]] = await conn.query(
      `SELECT COUNT(*) AS total, COALESCE(SUM(user_id = ?), 0) AS mine
       FROM reservations WHERE book_id = ? AND status = 'active'`,
      [userId, bookId]
    );
    if (Number(queue.mine) === 0 && Number(queue.total) >= book.available_copies) {
      throw httpError(409, "The available copies are reserved for other borrowers.");
    }

    const [result] = await conn.query(
      `INSERT INTO borrowings (book_id, user_id, due_date, processed_by)
       VALUES (?, ?, DATE_ADD(CURDATE(), INTERVAL ? DAY), ?)`,
      [bookId, userId, LOAN_DAYS, req.user.id]
    );
    await conn.query("UPDATE books SET available_copies = available_copies - 1 WHERE id = ?", [bookId]);
    await conn.query(
      `UPDATE reservations SET status = 'fulfilled'
       WHERE book_id = ? AND user_id = ? AND status = 'active'`,
      [bookId, userId]
    );

    await conn.commit();
    await logAudit(req.user.id, "BORROW", "Borrowing", result.insertId, `${book.title} to user #${userId}`);
    res.status(201).json({ message: `Book borrowed. Due in ${LOAN_DAYS} days.`, id: result.insertId });
  } catch (error) {
    await conn.rollback();
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error("Error borrowing book:", error);
    res.status(500).json({ message: "Failed to borrow book" });
  } finally {
    conn.release();
  }
});

// POST: return a book (computes the fine)
router.post("/:id/return", authorize("admin", "librarian"), async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ message: "Invalid record ID." });
  }

  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [[loan]] = await conn.query(
      "SELECT id, book_id FROM borrowings WHERE id = ? AND returned_at IS NULL FOR UPDATE",
      [id]
    );
    if (!loan) throw httpError(404, "Active borrowing record not found.");

    await conn.query(
      `UPDATE borrowings
       SET returned_at = NOW(),
           fine_amount = GREATEST(DATEDIFF(CURDATE(), due_date), 0) * ?
       WHERE id = ?`,
      [FINE_PER_DAY, id]
    );
    await conn.query("UPDATE books SET available_copies = available_copies + 1 WHERE id = ?", [loan.book_id]);
    const [[done]] = await conn.query("SELECT fine_amount FROM borrowings WHERE id = ?", [id]);

    await conn.commit();
    const fine = Number(done.fine_amount);
    await logAudit(req.user.id, "RETURN", "Borrowing", id, fine > 0 ? `Returned late, fine ${fine}` : "Returned on time");
    res.json({ message: fine > 0 ? `Returned late. Fine: ₱${fine.toFixed(2)}` : "Book returned on time.", fine });
  } catch (error) {
    await conn.rollback();
    if (error.status) return res.status(error.status).json({ message: error.message });
    console.error("Error returning book:", error);
    res.status(500).json({ message: "Failed to return book" });
  } finally {
    conn.release();
  }
});

// PATCH: mark a fine as paid
router.patch("/:id/pay-fine", authorize("admin", "librarian"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid record ID." });
    }

    const [result] = await db.query(
      `UPDATE borrowings SET fine_paid = 1
       WHERE id = ? AND returned_at IS NOT NULL AND fine_amount > 0 AND fine_paid = 0`,
      [id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "No unpaid fine found. Return the book first." });
    }
    await logAudit(req.user.id, "PAY_FINE", "Borrowing", id, "Fine marked as paid");
    res.json({ message: "Fine marked as paid" });
  } catch (error) {
    console.error("Error paying fine:", error);
    res.status(500).json({ message: "Failed to update fine" });
  }
});

module.exports = router;