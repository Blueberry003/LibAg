import { useEffect, useState } from "react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import PageHeader from "../components/PageHeader";
import Notice from "../components/Notice";
import { ReservationPlate } from "../components/Plates";
import { fmtDate } from "../lib/format";
import { getErrorMessage } from "../lib/errors";

export default function Reservations() {
  const { user } = useAuth();
  const isStaff = user.role !== "borrower";
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState(null);

  async function load() {
    try {
      const res = await api.get("/reservations");
      setRows(res.data);
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to load reservations.") });
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCancel(id) {
    if (!window.confirm("Cancel this reservation?")) return;
    try {
      setMessage(null);
      const res = await api.delete(`/reservations/${id}`);
      setMessage({ tone: "ok", text: res.data.message });
      await load();
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to cancel reservation.") });
    }
  }

  return (
    <div>
      <PageHeader
        title="Reservations"
        description="Reserve a book from the Books page when no copies are in. A reservation is fulfilled when the librarian lends you the book."
      />
      {message && <Notice tone={message.tone} className="mb-4">{message.text}</Notice>}

      <div className="panel overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              {isStaff && <th>Borrower</th>}
              <th>Book</th>
              <th>Reserved on</th>
              <th>Copies now</th>
              <th>Status</th>
              <th><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                {isStaff && <td className="font-semibold">{r.borrower}</td>}
                <td>{r.title}</td>
                <td>{fmtDate(r.created_at)}</td>
                <td>{r.available_copies}</td>
                <td><ReservationPlate status={r.status} /></td>
                <td>
                  <div className="flex justify-end">
                    {r.status === "active" && (
                      <button type="button" onClick={() => handleCancel(r.id)} className="btn btn-sm btn-danger">Cancel</button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={isStaff ? 6 : 5} className="table-empty">No reservations found.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
