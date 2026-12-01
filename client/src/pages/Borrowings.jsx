import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { LoanPlate } from "../components/Plates";
import { fmtDate, peso } from "../lib/format";
import { getErrorMessage } from "../lib/errors";

const filters = [
  { value: "", label: "All" },
  { value: "borrowed", label: "Borrowed" },
  { value: "overdue", label: "Overdue" },
  { value: "returned", label: "Returned" }
];

export default function Borrowings() {
  const { user } = useAuth();
  const isStaff = user.role !== "borrower";

  const [records, setRecords] = useState([]);
  const [borrowers, setBorrowers] = useState([]);
  const [books, setBooks] = useState([]);
  const [form, setForm] = useState({ user_id: "", book_id: "" });
  const [status, setStatus] = useState("");
  const [message, setMessage] = useState(null);

  async function loadRecords() {
    try {
      const res = await api.get("/borrowings", { params: { status: status || undefined } });
      setRecords(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load borrowing records.") });
    }
  }

  async function loadOptions() {
    if (!isStaff) return;
    try {
      const [u, b] = await Promise.all([
        api.get("/users", { params: { role: "borrower" } }),
        api.get("/books", { params: { available: 1 } })
      ]);
      setBorrowers(u.data.filter((x) => x.is_active));
      setBooks(b.data);
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load borrowers and books.") });
    }
  }

  useEffect(() => {
    loadRecords();
  }, [status]);

  useEffect(() => {
    loadOptions();
  }, []);

  async function refreshAll() {
    await loadRecords();
    await loadOptions();
  }

  async function handleBorrow(event) {
    event.preventDefault();
    try {
      setMessage(null);
      const res = await api.post("/borrowings", form);
      setMessage({ tone: "ok", text: res.data.message });
      setForm({ user_id: "", book_id: "" });
      await refreshAll();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to borrow book.") });
    }
  }

  async function handleReturn(id) {
    if (!window.confirm("Mark this book as returned?")) return;
    try {
      setMessage(null);
      const res = await api.post(`/borrowings/${id}/return`);
      setMessage({ tone: "ok", text: res.data.message });
      await refreshAll();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to return book.") });
    }
  }

  async function handlePayFine(id) {
    try {
      setMessage(null);
      const res = await api.patch(`/borrowings/${id}/pay-fine`);
      setMessage({ tone: "ok", text: res.data.message });
      await loadRecords();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to update fine.") });
    }
  }

  // A borrower's own total of fines that are still unpaid
  const owed = records
    .filter((r) => Number(r.fine) > 0 && !r.fine_paid)
    .reduce((sum, r) => sum + Number(r.fine), 0);

  return (
    <div>
      <PageHeader
        title={isStaff ? "Borrowings" : "My Borrowing History"}
        description={isStaff ? "Lend books, take returns, and settle fines." : "Everything you have borrowed, with due dates and fines."}
      />

      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}
      {!isStaff && owed > 0 && <Notice tone="error" className="mb-4">Unpaid fines: {peso(owed)}</Notice>}

      {isStaff && (
        <form onSubmit={handleBorrow} className="panel mb-6 grid gap-4 p-5 md:grid-cols-[1fr_1fr_auto]">
          <h2 className="text-2xl md:col-span-3">Borrow a book</h2>
          <div>
            <label htmlFor="borrower" className="label">Borrower</label>
            <select id="borrower" value={form.user_id} required className="input"
              onChange={(e) => setForm({ ...form, user_id: e.target.value })}>
              <option value="">Select borrower</option>
              {borrowers.map((b) => <option key={b.id} value={b.id}>{b.full_name} ({b.email})</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="book" className="label">Available book</label>
            <select id="book" value={form.book_id} required className="input"
              onChange={(e) => setForm({ ...form, book_id: e.target.value })}>
              <option value="">Select available book</option>
              {books.map((b) => <option key={b.id} value={b.id}>{b.title} ({b.available_copies} left)</option>)}
            </select>
          </div>
          <div className="flex items-end">
            <button type="submit" className="btn btn-primary w-full md:w-auto">Borrow</button>
          </div>
        </form>
      )}

      <div role="radiogroup" aria-label="Filter records" className="mb-4 flex flex-wrap gap-2">
        {filters.map((f) => (
          <button
            key={f.value}
            type="button"
            role="radio"
            aria-checked={status === f.value}
            onClick={() => setStatus(f.value)}
            className={`btn btn-sm ${status === f.value ? "btn-primary" : ""}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              {isStaff && <th>Borrower</th>}
              <th>Book</th>
              <th>Borrowed</th>
              <th>Due</th>
              <th>Returned</th>
              <th>State</th>
              <th>Fine</th>
              {isStaff && <th><span className="sr-only">Actions</span></th>}
            </tr>
          </thead>
          <tbody>
            {records.map((r) => (
              <tr key={r.id}>
                {isStaff && <td className="font-semibold">{r.borrower}</td>}
                <td>{r.title}</td>
                <td>{fmtDate(r.borrowed_at)}</td>
                <td>{fmtDate(r.due_date)}</td>
                <td>{fmtDate(r.returned_at)}</td>
                <td><LoanPlate record={r} /></td>
                <td>
                  {Number(r.fine) > 0 ? (
                    <span>
                      {peso(r.fine)}{" "}
                      <span className="text-sm text-muted">
                        {r.status === "returned" ? (r.fine_paid ? "paid" : "unpaid") : "running"}
                      </span>
                    </span>
                  ) : "-"}
                </td>
                {isStaff && (
                  <td>
                    <div className="flex justify-end gap-2">
                      {r.status !== "returned" && (
                        <button type="button" onClick={() => handleReturn(r.id)} className="btn btn-sm btn-ok">Return</button>
                      )}
                      {r.status === "returned" && Number(r.fine) > 0 && !r.fine_paid && (
                        <button type="button" onClick={() => handlePayFine(r.id)} className="btn btn-sm btn-primary">Mark paid</button>
                      )}
                    </div>
                  </td>
                )}
              </tr>
            ))}
            {records.length === 0 && (
              <tr><td colSpan={isStaff ? 8 : 6} className="table-empty">No records found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
