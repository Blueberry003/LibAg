import { useEffect, useState } from "react";
import api from "../services/api";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { ActionPlate } from "../components/Plates";
import { fmtDateTime } from "../lib/format";
import { getErrorMessage } from "../lib/errors";

const ACTIONS = [
  "LOGIN", "LOGIN_FAILED", "LOGOUT", "REGISTER", "CREATE", "UPDATE", "DELETE",
  "BORROW", "RETURN", "PAY_FINE", "RESERVE", "CANCEL_RESERVATION", "GENERATE_REPORT"
];

export default function AuditLogs() {
  const [logs, setLogs] = useState([]);
  const [filters, setFilters] = useState({ action: "", from: "", to: "" });
  const [error, setError] = useState("");

  useEffect(() => {
    api
      .get("/audit-logs", {
        params: {
          action: filters.action || undefined,
          from: filters.from || undefined,
          to: filters.to || undefined
        }
      })
      .then((res) => {
        setLogs(res.data);
        setError("");
      })
      .catch((err) => setError(getErrorMessage(err, "Unable to load audit logs.")));
  }, [filters]);

  return (
    <div>
      <PageHeader title="Audit Logs" description="Who did what and when. Entries can be read but never edited." />

      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="action" className="label">Action</label>
          <select id="action" value={filters.action} onChange={(e) => setFilters({ ...filters, action: e.target.value })} className="input w-auto">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{a.replaceAll("_", " ")}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="from" className="label">From</label>
          <input id="from" type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} className="input" />
        </div>
        <div>
          <label htmlFor="to" className="label">To</label>
          <input id="to" type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} className="input" />
        </div>
      </div>

      <Notice tone="error" className="mb-4">{error}</Notice>

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Timestamp</th>
              <th>User</th>
              <th>Action</th>
              <th>Entity</th>
              <th>ID</th>
              <th>Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td className="whitespace-nowrap">{fmtDateTime(log.created_at)}</td>
                <td>{log.full_name || "Unknown or guest"}</td>
                <td><ActionPlate action={log.action} /></td>
                <td>{log.entity}</td>
                <td>{log.entity_id ?? "-"}</td>
                <td>{log.details || "-"}</td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan="6" className="table-empty">No log entries found.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
