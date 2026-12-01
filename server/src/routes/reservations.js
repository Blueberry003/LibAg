const express = require("express");
const db = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const router = express.Router();
router.use(authenticate);

// GET: borrowers see their own, staff see all
router.get("/", async (req, res) => {
  try {
    let sql = `
      SELECT r.id, r.book_id, r.user_id, r.status, r.created_at,
             b.title, b.available_copies, u.full_name AS borrower
      FROM reservations r
      JOIN books b ON b.id = r.book_id
      JOIN users u ON u.id = r.user_id`;
    const params = [];
    if (req.user.role === "borrower") {
      sql += " WHERE r.user_id = ?";
      params.push(req.user.id);
    }
    sql += " ORDER BY r.id DESC";

    const [rows] = await db.query(sql, params);
    res.json(rows);
  } catch (error) {
    console.error("Error loading reservations:", error);
    res.status(500).json({ message: "Failed to load reservations" });
  }
});

// POST: reserve a book that has no available copies
router.post("/", async (req, res) => {
  try {
    const bookId = Number(req.body.book_id);
    const userId = req.user.role === "borrower" ? req.user.id : Number(req.body.user_id || req.user.id);
    if (!Number.isInteger(bookId) || bookId < 1) {
      return res.status(400).json({ message: "Select a book to reserve." });
    }

    const [[book]] = await db.query("SELECT title, available_copies FROM books WHERE id = ?", [bookId]);
    if (!book) return res.status(404).json({ message: "Book not found." });
    if (book.available_copies > 0) {
      return res.status(409).json({ message: "This book is available. Ask the librarian to borrow it." });
    }

    const [[existing]] = await db.query(
      `SELECT
         (SELECT COUNT(*) FROM reservations WHERE book_id = ? AND user_id = ? AND status = 'active') AS reserved,
         (SELECT COUNT(*) FROM borrowings WHERE book_id = ? AND user_id = ? AND returned_at IS NULL) AS borrowed`,
      [bookId, userId, bookId, userId]
    );
    if (existing.reserved > 0) return res.status(409).json({ message: "You already reserved this book." });
    if (existing.borrowed > 0) return res.status(409).json({ message: "You are currently borrowing this book." });

    const [result] = await db.query(
      "INSERT INTO reservations (book_id, user_id) VALUES (?, ?)",
      [bookId, userId]
    );
    await logAudit(req.user.id, "RESERVE", "Reservation", result.insertId, `${book.title} for user #${userId}`);
    res.status(201).json({ message: "Book reserved successfully", id: result.insertId });
  } catch (error) {
    console.error("Error reserving book:", error);
    res.status(500).json({ message: "Failed to reserve book" });
  }
});

// DELETE: cancel a reservation (owner or staff)
router.delete("/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid reservation ID." });
    }

    let sql = "UPDATE reservations SET status = 'cancelled' WHERE id = ? AND status = 'active'";
    const params = [id];
    if (req.user.role === "borrower") {
      sql += " AND user_id = ?";
      params.push(req.user.id);
    }

    const [result] = await db.query(sql, params);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Active reservation not found." });
    }
    await logAudit(req.user.id, "CANCEL_RESERVATION", "Reservation", id, "Cancelled");
    res.json({ message: "Reservation cancelled" });
  } catch (error) {
    console.error("Error cancelling reservation:", error);
    res.status(500).json({ message: "Failed to cancel reservation" });
  }
});

module.exports = router;