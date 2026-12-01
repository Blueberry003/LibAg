require("dotenv").config();
const bcrypt = require("bcryptjs");
const db = require("./config/db");

async function seed() {
  const users = [
    ["System Admin", "admin@libag.test", "admin123", "admin"],
    ["Lia Librarian", "librarian@libag.test", "librarian123", "librarian"],
    ["Ben Borrower", "borrower@libag.test", "borrower123", "borrower"]
  ];

  for (const [name, email, password, role] of users) {
    const hash = await bcrypt.hash(password, 10);
    await db.query(
      `INSERT IGNORE INTO users (full_name, email, password_hash, role)
       VALUES (?, ?, ?, ?)`,
      [name, email, hash, role]
    );
  }

  await db.query(
    "INSERT IGNORE INTO categories (name) VALUES ('Programming'), ('Networking'), ('Fiction')"
  );
  await db.query(
    "INSERT IGNORE INTO authors (name) VALUES ('Robert C. Martin'), ('Andrew S. Tanenbaum'), ('Jose Rizal')"
  );
  await db.query(
    `INSERT IGNORE INTO books (title, isbn, author_id, category_id, total_copies, available_copies)
     VALUES
     ('Clean Code', '9780132350884', 1, 1, 3, 3),
     ('Computer Networks', '9780132126953', 2, 2, 2, 2),
     ('Noli Me Tangere', '9780143039693', 3, 3, 4, 4)`
  );

  console.log("Seed complete");
  process.exit(0);
}

seed().catch((error) => {
  console.error(error);
  process.exit(1);
});