const express = require("express");
const db = require("../config/db");
const { authenticate, authorize } = require("../middleware/auth");
const { logAudit } = require("../utils/audit");

function makeLookupRouter(table, label) {
  const router = express.Router();
  router.use(authenticate);

  // GET: everyone logged in can read
  router.get("/", async (req, res) => {
    try {
      const [rows] = await db.query(`SELECT * FROM ${table} ORDER BY name`);
      res.json(rows);
    } catch (error) {
      console.error(error);
      res.status(500).json({ message: `Failed to load ${table}` });
    }
  });

  // POST: create
  router.post("/", authorize("admin", "librarian"), async (req, res) => {
    try {
      const name = String(req.body.name || "").trim();
      if (!name) return res.status(400).json({ message: "Name is required." });

      const [result] = await db.query(`INSERT INTO ${table} (name) VALUES (?)`, [name]);
      await logAudit(req.user.id, "CREATE", label, result.insertId, name);
      res.status(201).json({ message: `${label} saved successfully`, id: result.insertId });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: `${label} already exists.` });
      }
      console.error(error);
      res.status(500).json({ message: `Failed to save ${label.toLowerCase()}` });
    }
  });

  // PUT: update
  router.put("/:id", authorize("admin", "librarian"), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const name = String(req.body.name || "").trim();
      if (!Number.isInteger(id) || id < 1 || !name) {
        return res.status(400).json({ message: "Please enter valid details." });
      }

      const [result] = await db.query(`UPDATE ${table} SET name = ? WHERE id = ?`, [name, id]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: `${label} not found.` });
      }
      await logAudit(req.user.id, "UPDATE", label, id, `Renamed to ${name}`);
      res.json({ message: `${label} updated successfully` });
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: `${label} already exists.` });
      }
      console.error(error);
      res.status(500).json({ message: `Failed to update ${label.toLowerCase()}` });
    }
  });

  // DELETE
  router.delete("/:id", authorize("admin"), async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id < 1) {
        return res.status(400).json({ message: "Invalid ID." });
      }

      const [result] = await db.query(`DELETE FROM ${table} WHERE id = ?`, [id]);
      if (result.affectedRows === 0) {
        return res.status(404).json({ message: `${label} not found.` });
      }
      await logAudit(req.user.id, "DELETE", label, id, "Deleted");
      res.json({ message: `${label} deleted successfully` });
    } catch (error) {
      if (error.code === "ER_ROW_IS_REFERENCED_2") {
        return res.status(409).json({ message: `${label} is still used by books.` });
      }
      console.error(error);
      res.status(500).json({ message: `Failed to delete ${label.toLowerCase()}` });
    }
  });

  return router;
}

module.exports = { makeLookupRouter };