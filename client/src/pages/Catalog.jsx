import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { getErrorMessage } from "../lib/errors";

function LookupManager({ endpoint, label, plural }) {
  const { user } = useAuth();
  const isAdmin = user.role === "admin";
  const [items, setItems] = useState([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [message, setMessage] = useState(null);
  const inputId = `${label.toLowerCase()}-name`;

  async function load() {
    try {
      const res = await api.get(endpoint);
      setItems(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, `Unable to load ${plural.toLowerCase()}.`) });
    }
  }

  useEffect(() => {
    load();
  }, []);

  function reset() {
    setName("");
    setEditingId(null);
  }

  async function handleSave(event) {
    event.preventDefault();
    try {
      setMessage(null);
      if (editingId !== null) {
        await api.put(`${endpoint}/${editingId}`, { name });
        setMessage({ tone: "ok", text: `${label} updated successfully.` });
      } else {
        await api.post(endpoint, { name });
        setMessage({ tone: "ok", text: `${label} saved successfully.` });
      }
      reset();
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, `Unable to save ${plural.toLowerCase()}.`) });
    }
  }

  async function handleDelete(id) {
    if (!window.confirm(`Delete this ${label.toLowerCase()}?`)) return;
    try {
      setMessage(null);
      await api.delete(`${endpoint}/${id}`);
      if (editingId === id) reset();
      setMessage({ tone: "ok", text: `${label} deleted successfully.` });
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, `Failed to delete ${label.toLowerCase()}.`) });
    }
  }

  return (
    <section className="panel p-5" aria-label={plural}>
      <h2 className="mb-4 text-3xl">{plural}</h2>
      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}

      <form onSubmit={handleSave} className="mb-4 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor={inputId} className="label">{label} name</label>
          <input id={inputId} value={name} onChange={(e) => setName(e.target.value)} required className="input" />
        </div>
        <button type="submit" className="btn btn-primary">{editingId !== null ? "Update" : "Add"}</button>
        {editingId !== null && <button type="button" onClick={reset} className="btn">Cancel</button>}
      </form>

      <ul className="divide-y divide-line border-t border-line">
        {items.map((item) => (
          <li key={item.id} className="flex items-center justify-between gap-3 py-2">
            <span className="min-w-0 break-words">{item.name}</span>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => { setEditingId(item.id); setName(item.name); setMessage(null); }}
                className="btn btn-sm"
              >
                Edit
              </button>
              {isAdmin && (
                <button type="button" onClick={() => handleDelete(item.id)} className="btn btn-sm btn-danger">Delete</button>
              )}
            </div>
          </li>
        ))}
        {items.length === 0 && <li className="py-4 text-muted">Nothing here yet.</li>}
      </ul>
    </section>
  );
}

export default function Catalog() {
  return (
    <div>
      <PageHeader title="Categories & Authors" description="The lists every book record draws from." />
      <div className="grid gap-6 lg:grid-cols-2">
        <LookupManager endpoint="/categories" label="Category" plural="Categories"/>
        <LookupManager endpoint="/authors" label="Author" plural="Authors"/>
      </div>
    </div>
  );
}
