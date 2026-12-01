const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const router = express.Router();
router.use(authenticate);

const ROLES = ["admin", "librarian", "borrower"];

// GET: admin sees everyone, librarian sees borrowers only
router.get("/", authorize("admin", "librarian"), async (req, res) => {
  try {
    const role = req.user.role === "librarian" ? "borrower" : req.query.role;
    let sql = "SELECT id, full_name, email, role, is_active, created_at FROM users";
    const params = [];
    if (role) {
      sql += " WHERE role = ?";
      params.push(role);
    }
    sql += " ORDER BY id DESC";

    const [users] = await db.query(sql, params);
    res.json(users);
  } catch (error) {
    console.error("Error loading users:", error);
    res.status(500).json({ message: "Failed to load users" });
  }
});

// POST: create account with any role
router.post("/", authorize("admin"), async (req, res) => {
  try {
    const { full_name, email, password, role } = req.body;
    if (
      typeof full_name !== "string" || !full_name.trim() ||
      typeof email !== "string" || !email.includes("@") ||
      typeof password !== "string" || password.length < 6 ||
      !ROLES.includes(role)
    ) {
      return res.status(400).json({ message: "Please enter valid user details." });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)",
      [full_name.trim(), email.trim().toLowerCase(), hash, role]
    );
    await logAudit(req.user.id, "CREATE", "User", result.insertId, `${email} (${role})`);
    res.status(201).json({ message: "User saved successfully", id: result.insertId });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email is already registered." });
    }
    console.error("Error saving user:", error);
    res.status(500).json({ message: "Failed to save user" });
  }
});

// PUT: update (password is optional)
router.put("/:id", authorize("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    const { full_name, email, password, role, is_active } = req.body;
    if (
      !Number.isInteger(id) || id < 1 ||
      typeof full_name !== "string" || !full_name.trim() ||
      typeof email !== "string" || !email.includes("@") ||
      !ROLES.includes(role) ||
      (password && password.length < 6)
    ) {
      return res.status(400).json({ message: "Please enter valid user details." });
    }
    if (id === req.user.id && (role !== "admin" || !is_active)) {
      return res.status(400).json({ message: "You cannot demote or deactivate your own account." });
    }

    const fields = ["full_name = ?", "email = ?", "role = ?", "is_active = ?"];
    const params = [full_name.trim(), email.trim().toLowerCase(), role, is_active ? 1 : 0];
    if (password) {
      fields.push("password_hash = ?");
      params.push(await bcrypt.hash(password, 10));
    }
    params.push(id);

    const [result] = await db.query(`UPDATE users SET ${fields.join(", ")} WHERE id = ?`, params);
    if (result.affectedRows === 0) return res.status(404).json({ message: "User not found." });

    if (!is_active) {
      await db.query("UPDATE sessions SET is_active = 0 WHERE user_id = ?", [id]);
    }
    await logAudit(req.user.id, "UPDATE", "User", id, `${email} (${role}, ${is_active ? "active" : "inactive"})`);
    res.json({ message: "User updated successfully" });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email is already registered." });
    }
    console.error("Error updating user:", error);
    res.status(500).json({ message: "Failed to update user" });
  }
});

// DELETE
router.delete("/:id", authorize("admin"), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ message: "Invalid user ID." });
    }
    if (id === req.user.id) {
      return res.status(400).json({ message: "You cannot delete your own account." });
    }

    const [result] = await db.query("DELETE FROM users WHERE id = ?", [id]);
    if (result.affectedRows === 0) return res.status(404).json({ message: "User not found." });

    await logAudit(req.user.id, "DELETE", "User", id, "Deleted");
    res.json({ message: "User deleted successfully" });
  } catch (error) {
    if (error.code === "ER_ROW_IS_REFERENCED_2") {
      return res.status(409).json({
        message: "This user has borrowing records. Deactivate the account instead."
      });
    }
    console.error("Error deleting user:", error);
    res.status(500).json({ message: "Failed to delete user" });
  }
});

module.exports = router;