import { useEffect, useState } from "react";
import {
  ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid,
  BarChart, Bar
} from "recharts";
import api from "../services/api";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { LoanPlate } from "../components/Plates";
import { fmtDate, peso, monthLabel, daysFromToday } from "../lib/format";
import { getErrorMessage } from "../lib/errors";

const COLORS = { enamel: "#004a9c", gold: "#c69612", alert: "#bb0916", ok: "#0f6a31", grid: "#d5dbe3", tick: "#384352" };
const tick = { fill: COLORS.tick, fontSize: 13 };

const tabs = [
  { key: "overdue", label: "Overdue", tone: "alert", hint: "Return or follow up" },
  { key: "soon", label: "Due soon", tone: "signal", hint: "Due within 3 days" },
  { key: "fines", label: "Unpaid fines", tone: "enamel", hint: "Collect, then mark paid" }
];

const emptyText = {
  overdue: "Nothing is overdue. Every loan is on time.",
  soon: "No loans are due in the next 3 days.",
  fines: "No unpaid fines."
};

function shorten(text, max = 20) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [loans, setLoans] = useState([]);
  const [tab, setTab] = useState("overdue");
  const [error, setError] = useState("");
  const [message, setMessage] = useState(null);

  async function load() {
    try {
      const [s, l] = await Promise.all([api.get("/dashboard/stats"), api.get("/borrowings")]);
      setStats(s.data);
      setLoans(l.data);
      setError("");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to load the dashboard."));
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleReturn(id) {
    if (!window.confirm("Mark this book as returned?")) return;
    try {
      const res = await api.post(`/borrowings/${id}/return`);
      setMessage({ tone: "ok", text: res.data.message });
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to return book.") });
    }
  }

  async function handlePayFine(id) {
    try {
      const res = await api.patch(`/borrowings/${id}/pay-fine`);
      setMessage({ tone: "ok", text: res.data.message });
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to update fine.") });
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!stats) return <p className="text-ink-soft" role="status">Loading dashboard...</p>;

  const lists = {
    overdue: loans.filter((l) => l.status === "overdue"),
    soon: loans.filter((l) => l.status === "borrowed" && daysFromToday(l.due_date) <= 3),
    fines: loans.filter((l) => Number(l.fine) > 0 && !l.fine_paid)
  };
  const values = {
    overdue: lists.overdue.length,
    soon: lists.soon.length,
    fines: peso(stats.unpaidFines)
  };
  const rows = lists[tab];
  const { totals } = stats;
  const summary = [
    [totals.titles, "book titles"],
    [totals.copies, "copies"],
    [totals.borrowers, "borrowers"],
    [totals.active_loans, "active loans"],
    [totals.active_reservations, "active reservations"]
  ];
  const trend = stats.trend.map((r) => ({ ...r, label: monthLabel(r.month) }));
  const hasHistory = stats.byCategory.length > 0;

  return (
    <div>
      <PageHeader title="Dashboard" description="What needs action today, then the library at a glance." />

      <div role="tablist" aria-label="Work to do" className="mb-4 grid gap-3 sm:grid-cols-3">
        {tabs.map((t, index) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            id={`tab-${t.key}`}
            aria-selected={tab === t.key}
            aria-controls="worklist"
            data-tone={t.tone}
            onClick={() => setTab(t.key)}
            style={{ "--i": index }}
            className="plate-filter plate-enter"
          >
            <span className="plate-label">{t.label}</span>
            <span className="plate-value num">{values[t.key]}</span>
            <span className="plate-hint">{t.hint}</span>
          </button>
        ))}
      </div>

      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}

      <section id="worklist" role="tabpanel" aria-labelledby={`tab-${tab}`} className="panel mb-6 overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Borrower</th>
              <th>Book</th>
              <th>Due</th>
              <th>State</th>
              <th>Fine</th>
              <th><span className="sr-only">Action</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="font-semibold">{r.borrower}</td>
                <td>{r.title}</td>
                <td>{fmtDate(r.due_date)}</td>
                <td><LoanPlate record={r} /></td>
                <td>{Number(r.fine) > 0 ? peso(r.fine) : "-"}</td>
                <td className="text-right">
                  {r.status !== "returned" && (
                    <button type="button" onClick={() => handleReturn(r.id)} className="btn btn-sm btn-ok">Return</button>
                  )}
                  {r.status === "returned" && Number(r.fine) > 0 && !r.fine_paid && (
                    <button type="button" onClick={() => handlePayFine(r.id)} className="btn btn-sm btn-primary">Mark paid</button>
                  )}
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan="6" className="table-empty">{emptyText[tab]}</td></tr>
            )}
          </tbody>
        </table>
      </section>

      <dl className="mb-8 flex flex-wrap gap-x-8 gap-y-2">
        {summary.map(([value, label]) => (
          <div key={label} className="flex flex-row-reverse items-baseline justify-end gap-2">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="num font-display text-3xl font-bold">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="panel p-5" aria-label="Borrowing trend">
          <h2 className="mb-3 text-2xl">Borrowing trend, last 6 months</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
                <CartesianGrid stroke={COLORS.grid} vertical={false} />
                <XAxis dataKey="label" tick={tick} tickLine={false} />
                <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                <Tooltip />
                <Line type="monotone" dataKey="total" name="Borrowings" stroke={COLORS.enamel} strokeWidth={3} dot={{ r: 4, fill: COLORS.enamel }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="panel p-5" aria-label="Most borrowed books">
          <h2 className="mb-3 text-2xl">Most borrowed books</h2>
          {stats.topBooks.length === 0 ? (
            <p className="text-muted">No borrowings yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.topBooks} layout="vertical" margin={{ top: 0, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={COLORS.grid} horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={tick} tickLine={false} />
                  <YAxis type="category" dataKey="title" width={150} tick={tick} tickLine={false} tickFormatter={(t) => shorten(t)} />
                  <Tooltip />
                  <Bar dataKey="total" name="Times borrowed" fill={COLORS.gold} radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="panel p-5 lg:col-span-2" aria-label="Borrowings by category">
          <h2 className="mb-3 text-2xl">Borrowings by category</h2>
          {!hasHistory ? (
            <p className="text-muted">No borrowings yet.</p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stats.byCategory} margin={{ top: 8, right: 12, bottom: 0, left: -16 }}>
                  <CartesianGrid stroke={COLORS.grid} vertical={false} />
                  <XAxis dataKey="name" tick={tick} tickLine={false} />
                  <YAxis allowDecimals={false} tick={tick} tickLine={false} axisLine={false} />
                  <Tooltip />
                  <Bar dataKey="total" name="Borrowings" fill={COLORS.ok} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
