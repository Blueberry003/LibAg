const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const router = express.Router();
router.use(authenticate);

function parseBook(body) {
  const { title, isbn, author_id, category_id, total_copies } = body;
  const valid =
    typeof title === "string" && title.trim() &&
    Number.isInteger(Number(author_id)) && Number(author_id) > 0 &&
    Number.isInteger(Number(category_id)) && Number(category_id) > 0 &&
    Number.isInteger(Number(total_copies)) && Number(total_copies) >= 1;
  if (!valid) return null;

  return {
    title: title.trim(),
    isbn: String(isbn || "").trim() || null,
    author_id: Number(author_id),
    category_id: Number(category_id),
    total_copies: Number(total_copies)
  };
}

// GET: list with search and filters
router.get("/", async (req, res) => {
  try {
    const { search, category_id, available } = req.query;
    let sql = `
      SELECT b.*, a.name AS author_name, c.name AS category_name
      FROM books b
      JOIN authors a ON a.id = b.author_id
      JOIN categories c ON c.id = b.category_id
      WHERE 1 = 1`;
    const params = [];

    if (search) {
      sql += " AND (b.title LIKE ? OR b.isbn LIKE ? OR a.name LIKE ?)";
      const like = `%${search}%`;
      params.push(like, like, like);
    }
    if (category_id) {
      sql += " AND b.category_id = ?";
      params.push(Number(category_id));
    }
    if (available === "1") {
      sql += " AND b.available_copies > 0";
    }
    sql += " ORDER BY b.id DESC";

    const [books] = await db.query(sql, params);
    res.json(books);
  } catch (error) {
    console.error("Error loading books:", error);
    res.status(500).json({ message: "Failed to load books" });
  }
});

// POST: create
router.post("/", authorize("admin", "librarian"), async (req, res) => {
  try {
    const data = parseBook(req.body);
    if (!data) return res.status(400).json({ message: "Please enter valid book details." });

    const [result] = await db.query(
      `INSERT INTO books (title, isbn, author_id, category_id, total_copies, available_copies)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [data.title, data.isbn, data.author_id, data.category_id, data.total_copies, data.total_copies]
    );
    await logAudit(req.user.id, "CREATE", "Book", result.insertId, data.title);
    res.status(201).json({ message: "Book saved successfully", id: result.insertId });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "ISBN already exists." });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "Invalid author or category." });
    }
    console.error("Error saving book:", error);
    res.status(500).json({ message: "Failed to save book" });
  }
});

// PUT: update (keeps available copies consistent)
router.put("/:id", authorize("admin", "librarian"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const data = parseBook(req.body);
    if (!Number.isInteger(id) || id < 1 || !data) {
      return res.status(400).json({ message: "Please enter valid book details." });
    }

    const [rows] = await db.query(
      "SELECT total_copies, available_copies FROM books WHERE id = ?",
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Book not found." });

    const newAvailable = rows[0].available_copies + (data.total_copies - rows[0].total_copies);
    if (newAvailable < 0) {
      return res.status(400).json({
        message: "Total copies cannot be lower than the copies currently borrowed."
      });
    }

    await db.query(
      `UPDATE books
       SET title = ?, isbn = ?, author_id = ?, category_id = ?,
           total_copies = ?, available_copies = ?
       WHERE id = ?`,
      [data.title, data.isbn, data.author_id, data.category_id, data.total_copies, newAvailable, id]
    );
    await logAudit(req.user.id, "UPDATE", "Book", id, data.title);
    res.json({ message: "Book updated successfully" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "ISBN already exists." });
    }
    if (error.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(400).json({ message: "Invalid author or category." });
    }
    console.error("Error updating book:", error);
    res.status(500).json({ message: "Failed to update book" });
  }
});

// DELETE
router.delete("/:id", authorize("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid book ID." });
    }

    const [result] = await db.query("DELETE FROM books WHERE id = ?", [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "Book not found." });

    await logAudit(req.user.id, "DELETE", "Book", id, "Deleted");
    res.json({ message: "Book deleted successfully" });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({ message: "This book has borrowing or reservation records." });
    }
    console.error("Error deleting book:", error);
    res.status(500).json({ message: "Failed to delete book" });
  }
});

module.exports = router;