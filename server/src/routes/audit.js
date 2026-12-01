const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");

const router = express.Router();
router.use(authenticate, authorize("admin"));

// GET only. There is no edit or delete route, so logs cannot be changed.
router.get("/", async (req, res) => {
  try {
    const { user_id, action, from, to } = req.query;
    let sql = `
      SELECT a.id, a.user_id, u.full_name, a.action, a.entity, a.entity_id, a.details, a.created_at
      FROM audit_logs a
      LEFT JOIN users u ON u.id = a.user_id
      WHERE 1 = 1`;
    const params = [];

    if (user_id) { sql += " AND a.user_id = ?"; params.push(Number(user_id)); }
    if (action) { sql += " AND a.action = ?"; params.push(action); }
    if (from) { sql += " AND DATE(a.created_at) >= ?"; params.push(from); }
    if (to) { sql += " AND DATE(a.created_at) <= ?"; params.push(to); }
    sql += " ORDER BY a.id DESC LIMIT 500";

    const [logs] = await db.query(sql, params);
    res.json(logs);
  } catch (error) {
    console.error("Error loading audit logs:", error);
    res.status(500).json({ message: "Failed to load audit logs" });
  }
});

module.exports = router;