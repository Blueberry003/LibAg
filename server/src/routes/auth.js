const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const db = require("../config/db");
const { authenticate } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

const router = express.Router();

// POST: Register (public, always creates a borrower)
router.post("/register", async (req, res) => {
  try {
    const { full_name, email, password } = req.body;
    if (
      typeof full_name !== "string" || !full_name.trim() ||
      typeof email !== "string" || !email.includes("@") ||
      typeof password !== "string" || password.length < 6
    ) {
      return res.status(400).json({
        message: "Enter a name, a valid email, and a password of at least 6 characters."
      });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await db.query(
      `INSERT INTO users (full_name, email, password_hash, role)
       VALUES (?, ?, ?, 'borrower')`,
      [full_name.trim(), email.trim().toLowerCase(), hash]
    );

    await logAudit(result.insertId, "REGISTER", "User", result.insertId, email);
    res.status(201).json({ message: "Account created. You can now log in." });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({ message: "Email is already registered." });
    }
    console.error("Register error:", error);
    res.status(500).json({ message: "Failed to register" });
  }
});

// POST: Login
router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");

    const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
    const user = rows[0];
    const valid = user && (await bcrypt.compare(password, user.password_hash));

    if (!valid) {
      await logAudit(user ? user.id : null, "LOGIN_FAILED", "User", user ? user.id : null, email);
      return res.status(401).json({ message: "Invalid email or password." });
    }
    if (!user.is_active) {
      return res.status(403).json({ message: "This account is deactivated." });
    }

    const jti = crypto.randomUUID();
    await db.query(
      `INSERT INTO sessions (user_id, token_id, expires_at)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 2 HOUR))`,
      [user.id, jti]
    );

    const token = jwt.sign({ id: user.id, jti }, process.env.JWT_SECRET, { expiresIn: "2h" });
    await logAudit(user.id, "LOGIN", "User", user.id, "Logged in");

    res.json({
      token,
      user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role }
    });
  } catch (error) {
    console.error("Login error:", error);
    res.status(500).json({ message: "Failed to log in" });
  }
});

// POST: Logout (ends the session on the server)
router.post("/logout", authenticate, async (req, res) => {
  try {
    await db.query("UPDATE sessions SET is_active = 0 WHERE token_id = ?", [req.user.jti]);
    await logAudit(req.user.id, "LOGOUT", "User", req.user.id, "Logged out");
    res.json({ message: "Logged out" });
  } catch (error) {
    console.error("Logout error:", error);
    res.status(500).json({ message: "Failed to log out" });
  }
});

// GET: Current user
router.get("/me", authenticate, async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT id, full_name, email, role FROM users WHERE id = ?",
      [req.user.id]
    );
    res.json(rows[0]);
  } catch (error) {
    console.error("Me error:", error);
    res.status(500).json({ message: "Failed to load profile" });
  }
});

module.exports = router;