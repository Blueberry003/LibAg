import { useState } from "react";
import { Printer } from "lucide-react";
import api from "../services/api";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { LoanPlate } from "../components/Plates";
import { fmtDate, peso } from "../lib/format";
import { getErrorMessage } from "../lib/errors";

export default function Reports() {
  const [filters, setFilters] = useState({ from: "", to: "", status: "" });
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");

  async function handleGenerate(event) {
    event.preventDefault();
    try {
      setError("");
      const res = await api.get("/reports/borrowings", {
        params: {
          from: filters.from || undefined,
          to: filters.to || undefined,
          status: filters.status || undefined
        }
      });
      setReport(res.data);
    } catch (err) {
      setError(getErrorMessage(err, "Unable to generate report."));
    }
  }

  const summary = report && [
    [report.summary.total, "records"],
    [report.summary.returned, "returned"],
    [report.summary.overdue, "overdue"],
    [peso(report.summary.totalFines), "in fines"]
  ];

  return (
    <div>
      <PageHeader title="Borrowing Report" description="Pick a period, then print or save it as a PDF from the print dialog." />

      <form onSubmit={handleGenerate} className="panel mb-6 flex flex-wrap items-end gap-4 p-5 print:hidden">
        <div>
          <label htmlFor="from" className="label">From</label>
          <input id="from" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="input" />
        </div>
        <div>
          <label htmlFor="to" className="label">To</label>
          <input id="to" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="input" />
        </div>
        <div>
          <label htmlFor="status" className="label">Status</label>
          <select id="status" value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })} className="input">
            <option value="">All</option>
            <option value="borrowed">Borrowed</option>
            <option value="overdue">Overdue</option>
            <option value="returned">Returned</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary">Generate</button>
        {report && (
          <button type="button" onClick={() => window.print()} className="btn">
            <Printer size={18} aria-hidden="true" />
            Print / Save as PDF
          </button>
        )}
      </form>

      <Notice tone="error" className="mb-4">{error}</Notice>

      {report && (
        <div>
          <p className="mb-3 text-ink-soft">
            Period: {filters.from || "start"} to {filters.to || "today"}
            {filters.status ? `, status: ${filters.status}` : ""}
          </p>

          <dl className="mb-6 flex flex-wrap gap-x-8 gap-y-2">
            {summary.map(([value, label]) => (
              <div key={label} className="flex flex-row-reverse items-baseline justify-end gap-2">
                <dt className="text-ink-soft">{label}</dt>
                <dd className="num font-display text-3xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <div className="panel overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Borrower</th>
                  <th>Book</th>
                  <th>Borrowed</th>
                  <th>Due</th>
                  <th>Returned</th>
                  <th>State</th>
                  <th>Fine</th>
                </tr>
              </thead>
              <tbody>
                {report.rows.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold">{r.borrower}</td>
                    <td>{r.title}</td>
                    <td>{fmtDate(r.borrowed_at)}</td>
                    <td>{fmtDate(r.due_date)}</td>
                    <td>{fmtDate(r.returned_at)}</td>
                    <td><LoanPlate record={r} /></td>
                    <td>{Number(r.fine) > 0 ? peso(r.fine) : "-"}</td>
                  </tr>
                ))}
                {report.rows.length === 0 && (
                  <tr><td colSpan="7" className="table-empty">No records match these filters.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
