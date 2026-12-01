const jwt = require("jsonwebtoken");
const db = require("../config/db");

async function authenticate(req, res, next) {
  try {
    const header = req.headers.authorization || "";
    const token = header.startsWith("Bearer ") ? header.slice(7) : null;
    if (!token) {
      return res.status(401).json({ message: "Not logged in." });
    }

    const payload = jwt.verify(token, process.env.JWT_SECRET);

    const [rows] = await db.query(
      `SELECT u.id, u.role
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_id = ? AND s.is_active = 1
         AND s.expires_at > NOW() AND u.is_active = 1`,
      [payload.jti]
    );

    if (rows.length === 0) {
      return res.status(401).json({ message: "Session expired. Please log in again." });
    }

    req.user = { id: rows[0].id, role: rows[0].role, jti: payload.jti };
    next();
  } catch (error) {
    res.status(401).json({ message: "Invalid or expired token." });
  }
}

function authorize(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ message: "You do not have permission to do this." });
    }
    next();
  };
}

module.exports = { authenticate, authorize };