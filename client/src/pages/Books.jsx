import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { AvailabilityPlate } from "../components/Plates";
import { getErrorMessage, isCanceled } from "../lib/errors";
import { useDebounce } from "../lib/useDebounce";

const emptyForm = { title: "", isbn: "", author_id: "", category_id: "", total_copies: 1 };

export default function Books() {
  const { user } = useAuth();
  const isStaff = user.role !== "borrower";
  const isAdmin = user.role === "admin";

  const [books, setBooks] = useState([]);
  const [authors, setAuthors] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);
  const query = useDebounce(search, 300);

  // Cancel the previous request so a slow answer can never overwrite a newer one
  useEffect(() => {
    const controller = new AbortController();
    api
      .get("/books", {
        signal: controller.signal,
        params: {
          search: query || undefined,
          category_id: categoryId || undefined,
          available: availableOnly ? 1 : undefined
        }
      })
      .then((res) => setBooks(res.data))
      .catch((err) => {
        if (!isCanceled(err)) setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load books.") });
      });
    return () => controller.abort();
  }, [query, categoryId, availableOnly, reloadKey]);

  useEffect(() => {
    Promise.all([api.get("/authors"), api.get("/categories")])
      .then(([a, c]) => {
        setAuthors(a.data);
        setCategories(c.data);
      })
      .catch((err) => setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load authors and categories.") }));
  }, []);

  const reload = () => setReloadKey((n) => n + 1);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSave(event) {
    event.preventDefault();
    try {
      setSaving(true);
      setMessage(null);
      if (editingId !== null) {
        await api.put(`/books/${editingId}`, form);
        setMessage({ tone: "ok", text: "Book updated successfully." });
      } else {
        await api.post("/books", form);
        setMessage({ tone: "ok", text: "Book saved successfully." });
      }
      setEditingId(null);
      setForm(emptyForm);
      reload();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to save book.") });
    } finally {
      setSaving(false);
    }
  }

  function handleEdit(book) {
    setEditingId(book.id);
    setForm({
      title: book.title,
      isbn: book.isbn || "",
      author_id: String(book.author_id),
      category_id: String(book.category_id),
      total_copies: String(book.total_copies)
    });
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage(null);
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this book?")) return;
    try {
      setMessage(null);
      await api.delete(`/books/${id}`);
      if (editingId === id) handleCancelEdit();
      setMessage({ tone: "ok", text: "Book deleted successfully." });
      reload();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Failed to delete book.") });
    }
  }

  async function handleReserve(bookId) {
    try {
      setMessage(null);
      const res = await api.post("/reservations", { book_id: bookId });
      setMessage({ tone: "ok", text: res.data.message });
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to reserve book.") });
    }
  }

  return (
    <div>
      <PageHeader
        title="Books"
        description={isStaff ? "Search the catalog and manage book records." : "Find a book and reserve it when no copies are in."}
      />

      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}

      {isStaff && (
        <form onSubmit={handleSave} className="panel mb-6 grid gap-4 p-5 md:grid-cols-2 lg:grid-cols-6">
          <h2 className="text-2xl md:col-span-2 lg:col-span-6">
            {editingId !== null ? "Edit book" : "Add new book"}
          </h2>
          <div className="md:col-span-2 lg:col-span-2">
            <label htmlFor="title" className="label">Title</label>
            <input id="title" name="title" value={form.title} onChange={handleChange} required className="input" />
          </div>
          <div className="lg:col-span-2">
            <label htmlFor="isbn" className="label">ISBN (optional)</label>
            <input id="isbn" name="isbn" value={form.isbn} onChange={handleChange} className="input" />
          </div>
          <div>
            <label htmlFor="author_id" className="label">Author</label>
            <select id="author_id" name="author_id" value={form.author_id} onChange={handleChange} required className="input">
              <option value="">Select author</option>
              {authors.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="category_id" className="label">Category</label>
            <select id="category_id" name="category_id" value={form.category_id} onChange={handleChange} required className="input">
              <option value="">Select category</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="total_copies" className="label">Total copies</label>
            <input id="total_copies" name="total_copies" type="number" min="1" step="1" value={form.total_copies} onChange={handleChange} required className="input" />
          </div>
          <div className="flex items-end gap-2 md:col-span-2 lg:col-span-3">
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? "Saving..." : editingId !== null ? "Update Book" : "Save Book"}
            </button>
            {editingId !== null && (
              <button type="button" onClick={handleCancelEdit} className="btn">Cancel</button>
            )}
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="relative w-full sm:w-80">
          <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
          <input
            type="search"
            aria-label="Search books"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, author, or ISBN"
            className="input pl-10"
          />
        </div>
        <select aria-label="Filter by category" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input w-auto">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <label className="flex items-center gap-2 font-medium">
          <input type="checkbox" className="size-5" checked={availableOnly} onChange={(e) => setAvailableOnly(e.target.checked)} />
          Available only
        </label>
      </div>

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Title</th>
              <th>Author</th>
              <th>Category</th>
              <th>ISBN</th>
              <th>Available</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {books.map((book) => (
              <tr key={book.id}>
                <td className="font-semibold">{book.title}</td>
                <td>{book.author_name}</td>
                <td>{book.category_name}</td>
                <td>{book.isbn || "-"}</td>
                <td><AvailabilityPlate available={book.available_copies} total={book.total_copies} /></td>
                <td>
                  <div className="flex justify-end gap-2">
                    {isStaff && (
                      <button type="button" onClick={() => handleEdit(book)} className="btn btn-sm">Edit</button>
                    )}
                    {isAdmin && (
                      <button type="button" onClick={() => handleDelete(book.id)} className="btn btn-sm btn-danger">Delete</button>
                    )}
                    {!isStaff && book.available_copies === 0 && (
                      <button type="button" onClick={() => handleReserve(book.id)} className="btn btn-sm btn-primary">Reserve</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {books.length === 0 && (
              <tr><td colSpan="6" className="table-empty">No books found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
