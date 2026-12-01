// Run with the server already started:  npm run check
// Logs in as the 3 demo accounts and verifies that every endpoint the frontend
// calls returns the fields the pages read, that roles are enforced, and that
// the borrow, return, fine, and reservation flow behaves. It creates temporary
// "ZZ Check" rows and deletes them at the end (audit log entries stay).
require("dotenv").config();
const db = require("./config/db");

const BASE = `http://localhost:${process.env.PORT || 5000}/api`;
const FINE = Number(process.env.FINE_PER_DAY) || 5;
let passed = 0;
let failed = 0;

function check(condition, label, extra) {
  if (condition) {
    passed++;
    console.log(`  ok    ${label}`);
  } else {
    failed++;
    console.log(`  FAIL  ${label}${extra ? ` -> ${extra}` : ""}`);
  }
}

async function call(method, path, token, body, raw) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: raw !== undefined ? raw : body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  return { status: res.status, data };
}

function keys(obj, list, label) {
  const missing = list.filter((k) => !obj || !(k in obj));
  check(missing.length === 0, label, missing.length ? `missing: ${missing.join(", ")}` : "");
}

async function login(email, password) {
  const r = await call("POST", "/auth/login", null, { email, password });
  return { token: r.data?.token, status: r.status, user: r.data?.user };
}

async function main() {
  console.log("\nHealth and errors");
  const health = await call("GET", "/health");
  check(health.status === 200, "GET /health");
  const unknown = await call("GET", "/nope");
  check(unknown.status === 404 && unknown.data?.message, "unknown route returns JSON 404");
  const badJson = await call("POST", "/auth/login", null, null, "{bad json");
  check(badJson.status === 400 && badJson.data?.message, "malformed JSON returns JSON 400");
  const noToken = await call("GET", "/books");
  check(noToken.status === 401, "no token returns 401");

  console.log("\nLogin");
  const admin = await login("admin@libag.test", "admin123");
  const lib = await login("librarian@libag.test", "librarian123");
  const bor = await login("borrower@libag.test", "borrower123");
  check(admin.token && lib.token && bor.token, "all three demo accounts can log in", "run npm run seed first");
  if (!(admin.token && lib.token && bor.token)) return;
  keys(admin.user, ["id", "full_name", "email", "role"], "login returns user fields");
  const wrong = await login("admin@libag.test", "wrong-password");
  check(wrong.status === 401, "wrong password returns 401");

  const me = await call("GET", "/auth/me", admin.token);
  keys(me.data, ["id", "full_name", "email", "role"], "GET /auth/me fields");

  console.log("\nField contracts (what the pages read)");
  const books = await call("GET", "/books", admin.token);
  check(Array.isArray(books.data), "GET /books returns an array");
  if (books.data?.length) keys(books.data[0], ["id", "title", "isbn", "author_id", "category_id", "author_name", "category_name", "total_copies", "available_copies"], "book fields");
  for (const path of ["/categories", "/authors"]) {
    const r = await call("GET", path, admin.token);
    check(Array.isArray(r.data), `GET ${path} returns an array`);
    if (r.data?.length) keys(r.data[0], ["id", "name"], `${path} fields`);
  }
  const users = await call("GET", "/users", admin.token);
  keys(users.data?.[0], ["id", "full_name", "email", "role", "is_active", "created_at"], "user fields");
  check(!("password_hash" in (users.data?.[0] || {})), "users never expose password_hash");
  const stats = await call("GET", "/dashboard/stats", admin.token);
  keys(stats.data?.totals, ["titles", "copies", "borrowers", "active_loans", "overdue", "active_reservations"], "dashboard totals");
  check(typeof stats.data?.unpaidFines === "number", "dashboard unpaidFines is a number");
  check(stats.data?.trend?.length === 6, "dashboard trend always has 6 months");
  keys(stats.data?.trend?.[0], ["month", "total"], "trend fields");
  check(Array.isArray(stats.data?.topBooks) && Array.isArray(stats.data?.byCategory), "topBooks and byCategory are arrays");
  const report = await call("GET", "/reports/borrowings", admin.token);
  keys(report.data?.summary, ["total", "returned", "overdue", "totalFines"], "report summary fields");
  const audit = await call("GET", "/audit-logs", admin.token);
  keys(audit.data?.[0], ["id", "full_name", "action", "entity", "entity_id", "details", "created_at"], "audit log fields");

  console.log("\nRole enforcement");
  check((await call("GET", "/users", bor.token)).status === 403, "borrower cannot list users");
  check((await call("GET", "/dashboard/stats", bor.token)).status === 403, "borrower cannot open dashboard");
  check((await call("GET", "/audit-logs", bor.token)).status === 403, "borrower cannot read audit logs");
  check((await call("POST", "/books", bor.token, { title: "x" })).status === 403, "borrower cannot create books");
  check((await call("DELETE", "/books/1", lib.token)).status === 403, "librarian cannot delete books");
  check((await call("GET", "/audit-logs", lib.token)).status === 403, "librarian cannot read audit logs");
  const libUsers = await call("GET", "/users", lib.token);
  check(libUsers.status === 200 && libUsers.data.every((u) => u.role === "borrower"), "librarian sees borrowers only");

  console.log("\nBorrow, fine, reserve flow (temporary ZZ Check rows)");
  let categoryId, authorId, bookId, tempUserId;
  try {
    const cat = await call("POST", "/categories", lib.token, { name: "ZZ Check Category" });
    const auth = await call("POST", "/authors", lib.token, { name: "ZZ Check Author" });
    check(cat.status === 201 && auth.status === 201, "create category and author", JSON.stringify([cat.data, auth.data]));
    categoryId = cat.data?.id;
    authorId = auth.data?.id;
    const book = await call("POST", "/books", lib.token, { title: "ZZ Check Book", isbn: "ZZ-CHECK-1", author_id: authorId, category_id: categoryId, total_copies: 1 });
    check(book.status === 201, "create book with 1 copy", JSON.stringify(book.data));
    bookId = book.data?.id;
    const dup = await call("POST", "/books", lib.token, { title: "ZZ Dup", isbn: "ZZ-CHECK-1", author_id: authorId, category_id: categoryId, total_copies: 1 });
    check(dup.status === 409, "duplicate ISBN returns 409");

    const second = await call("POST", "/users", admin.token, { full_name: "ZZ Check Borrower", email: "zz-check@libag.test", password: "check123", role: "borrower" });
    check(second.status === 201, "admin creates a second borrower", JSON.stringify(second.data));
    tempUserId = second.data?.id;
    const bor2 = await login("zz-check@libag.test", "check123");
    check(!!bor2.token, "second borrower can log in");

    const borrower = libUsers.data.find((u) => u.email === "borrower@libag.test");
    const borrow = await call("POST", "/borrowings", lib.token, { user_id: borrower.id, book_id: bookId });
    check(borrow.status === 201, "borrow succeeds", JSON.stringify(borrow.data));
    const loanId = borrow.data?.id;
    let b = (await call("GET", "/books", lib.token)).data.find((x) => x.id === bookId);
    check(b.available_copies === 0, "available copies drop to 0");
    check((await call("POST", "/borrowings", lib.token, { user_id: borrower.id, book_id: bookId })).status === 409, "cannot borrow an unavailable book");
    check((await call("POST", "/reservations", bor.token, { book_id: bookId })).status === 409, "borrower cannot reserve a book they are holding");

    const reserve = await call("POST", "/reservations", bor2.token, { book_id: bookId });
    check(reserve.status === 201, "second borrower can reserve the unavailable book", JSON.stringify(reserve.data));
    check((await call("POST", "/reservations", bor2.token, { book_id: bookId })).status === 409, "duplicate reservation returns 409");
    const myRes = await call("GET", "/reservations", bor2.token);
    keys(myRes.data?.[0], ["id", "book_id", "user_id", "status", "created_at", "title", "available_copies", "borrower"], "reservation fields");
    check(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(myRes.data?.[0]?.created_at || ""), "reservation created_at is a plain datetime string", myRes.data?.[0]?.created_at);

    await db.query("UPDATE borrowings SET due_date = DATE_SUB(CURDATE(), INTERVAL 3 DAY) WHERE id = ?", [loanId]);
    const mine = await call("GET", "/borrowings", bor.token);
    const row = mine.data.find((x) => x.id === loanId);
    keys(row, ["id", "book_id", "user_id", "title", "borrower", "borrowed_at", "due_date", "returned_at", "fine_paid", "status", "fine"], "borrowing fields");
    check(row?.status === "overdue", "backdated loan reads as overdue", row?.status);
    check(Number(row?.fine) === 3 * FINE, `running fine is 3 days x ${FINE}`, row?.fine);
    check(/^\d{4}-\d{2}-\d{2}$/.test(row?.due_date), "due_date is a plain YYYY-MM-DD string", row?.due_date);
    check(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(row?.borrowed_at), "borrowed_at is a plain datetime string", row?.borrowed_at);
    check(mine.data.every((x) => x.user_id === borrower.id), "borrower sees only their own loans");

    const od = await call("GET", "/borrowings?status=overdue", lib.token);
    check(od.data.some((x) => x.id === loanId), "status=overdue filter finds it");
    const dash = await call("GET", "/dashboard/stats", lib.token);
    check(dash.data.totals.overdue >= 1 && dash.data.unpaidFines >= 3 * FINE, "dashboard counts the overdue loan and its running fine");

    const ret = await call("POST", `/borrowings/${loanId}/return`, lib.token);
    check(ret.status === 200 && ret.data?.fine === 3 * FINE, "return locks in the fine", JSON.stringify(ret.data));
    b = (await call("GET", "/books", lib.token)).data.find((x) => x.id === bookId);
    check(b.available_copies === 1, "available copies restored on return");
    check((await call("PATCH", `/borrowings/${loanId}/pay-fine`, lib.token)).status === 200, "mark fine as paid");
    check((await call("PATCH", `/borrowings/${loanId}/pay-fine`, lib.token)).status === 404, "paying twice returns 404");

    const blocked = await call("POST", "/borrowings", lib.token, { user_id: borrower.id, book_id: bookId });
    check(blocked.status === 409, "returned copy is held for the reservation queue", JSON.stringify(blocked.data));
    const again = await call("POST", "/borrowings", lib.token, { user_id: tempUserId, book_id: bookId });
    check(again.status === 201, "the reserver can borrow the returned copy", JSON.stringify(again.data));
    const resAfter = (await call("GET", "/reservations", bor2.token)).data.find((x) => x.id === reserve.data.id);
    check(resAfter?.status === "fulfilled", "reservation becomes fulfilled");
    if (again.data?.id) await call("POST", `/borrowings/${again.data.id}/return`, lib.token);

    console.log("\nSession");
    const temp = await login("borrower@libag.test", "borrower123");
    check((await call("GET", "/auth/me", temp.token)).status === 200, "fresh session works");
    await call("POST", "/auth/logout", temp.token);
    check((await call("GET", "/auth/me", temp.token)).status === 401, "token is rejected after logout");
  } finally {
    if (tempUserId) {
      await db.query("DELETE FROM borrowings WHERE user_id = ?", [tempUserId]);
      await db.query("DELETE FROM reservations WHERE user_id = ?", [tempUserId]);
    }
    if (bookId) {
      await db.query("DELETE FROM borrowings WHERE book_id = ?", [bookId]);
      await db.query("DELETE FROM reservations WHERE book_id = ?", [bookId]);
      await db.query("DELETE FROM books WHERE id = ?", [bookId]);
    }
    if (tempUserId) await db.query("DELETE FROM users WHERE id = ?", [tempUserId]);
    if (authorId) await db.query("DELETE FROM authors WHERE id = ?", [authorId]);
    if (categoryId) await db.query("DELETE FROM categories WHERE id = ?", [categoryId]);
  }

  console.log(`\n${passed} passed, ${failed} failed`);
}

main()
  .catch((error) => {
    failed++;
    console.error("Check crashed:", error.message);
  })
  .finally(() => process.exit(failed ? 1 : 0));
