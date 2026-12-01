import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { ActivePlate, RolePlate } from "../components/Plates";
import { getErrorMessage } from "../lib/errors";

const emptyForm = { full_name: "", email: "", password: "", role: "borrower", is_active: true };

export default function Users() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState(null);

  async function loadUsers() {
    try {
      const res = await api.get("/users");
      setUsers(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load users.") });
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSave(event) {
    event.preventDefault();
    try {
      setMessage(null);
      if (editingId !== null) {
        await api.put(`/users/${editingId}`, form);
        setMessage({ tone: "ok", text: "User updated successfully." });
      } else {
        await api.post("/users", form);
        setMessage({ tone: "ok", text: "User saved successfully." });
      }
      setEditingId(null);
      setForm(emptyForm);
      await loadUsers();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to save user.") });
    }
  }

  function handleEdit(u) {
    setEditingId(u.id);
    setForm({ full_name: u.full_name, email: u.email, password: "", role: u.role, is_active: Boolean(u.is_active) });
    setMessage(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleCancelEdit() {
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleDelete(id) {
    if (!window.confirm("Are you sure you want to delete this user?")) return;
    try {
      setMessage(null);
      await api.delete(`/users/${id}`);
      setMessage({ tone: "ok", text: "User deleted successfully." });
      await loadUsers();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Failed to delete user.") });
    }
  }

  return (
    <div>
      <PageHeader title="User Accounts" description="Create accounts, set roles, and deactivate access." />
      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}

      <form onSubmit={handleSave} className="panel mb-6 grid gap-4 p-5 md:grid-cols-2">
        <h2 className="text-2xl md:col-span-2">{editingId !== null ? "Edit user" : "Add new user"}</h2>
        <div>
          <label htmlFor="full_name" className="label">Full name</label>
          <input id="full_name" name="full_name" value={form.full_name} onChange={handleChange} required className="input" />
        </div>
        <div>
          <label htmlFor="email" className="label">Email</label>
          <input id="email" name="email" type="email" value={form.email} onChange={handleChange} required className="input" />
        </div>
        <div>
          <label htmlFor="password" className="label">
            {editingId !== null ? "New password (leave blank to keep)" : "Password (min 6 characters)"}
          </label>
          <input id="password" name="password" type="password" value={form.password} onChange={handleChange}
            required={editingId === null} autoComplete="new-password" className="input" />
        </div>
        <div>
          <label htmlFor="role" className="label">Role</label>
          <select id="role" name="role" value={form.role} onChange={handleChange} className="input">
            <option value="borrower">Borrower</option>
            <option value="librarian">Librarian</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        {editingId !== null && (
          <label className="flex items-center gap-2 font-medium md:col-span-2">
            <input type="checkbox" className="size-5" checked={form.is_active}
              onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            Account is active
          </label>
        )}
        <div className="flex gap-2 md:col-span-2">
          <button type="submit" className="btn btn-primary">{editingId !== null ? "Update User" : "Save User"}</button>
          {editingId !== null && <button type="button" onClick={handleCancelEdit} className="btn">Cancel</button>}
        </div>
      </form>

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Role</th>
              <th>Status</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td className="font-semibold">{u.full_name}</td>
                <td>{u.email}</td>
                <td><RolePlate role={u.role} /></td>
                <td><ActivePlate active={Boolean(u.is_active)} /></td>
                <td>
                  <div className="flex justify-end gap-2">
                    <button type="button" onClick={() => handleEdit(u)} className="btn btn-sm">Edit</button>
                    {u.id !== me.id && (
                      <button type="button" onClick={() => handleDelete(u.id)} className="btn btn-sm btn-danger">Delete</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {users.length === 0 && <tr><td colSpan="5" className="table-empty">No users found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
