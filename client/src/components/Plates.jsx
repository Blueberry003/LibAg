import { daysFromToday, fmtShort } from "../lib/format";

// The state plate for a borrowing record: overdue, due, on loan, or returned
export function LoanPlate({ record }) {
  if (record.status === "returned") {
    return <span className="plate plate-returned">Returned</span>;
  }
  const days = daysFromToday(record.due_date);
  if (record.status === "overdue") {
    const late = Math.abs(days);
    return <span className="plate plate-overdue">Overdue {late} {late === 1 ? "day" : "days"}</span>;
  }
  if (days <= 3) {
    return (
      <span className="plate plate-due">
        {days === 0 ? "Due today" : `Due ${fmtShort(record.due_date)}`}
      </span>
    );
  }
  return <span className="plate plate-onloan">Due {fmtShort(record.due_date)}</span>;
}

const reservationClass = {
  active: "plate-due",
  fulfilled: "plate-returned",
  cancelled: "plate-quiet"
};

export function ReservationPlate({ status }) {
  return <span className={`plate ${reservationClass[status] || "plate-quiet"}`}>{status}</span>;
}

export function AvailabilityPlate({ available, total }) {
  if (available === 0) {
    return <span className="plate plate-none">All out 0/{total}</span>;
  }
  return <span className="plate plate-returned">{available}/{total} in</span>;
}

export function ActivePlate({ active }) {
  return active
    ? <span className="plate plate-returned">Active</span>
    : <span className="plate plate-quiet">Inactive</span>;
}

const roleClass = { admin: "plate-none", librarian: "plate-onloan", borrower: "plate-quiet" };

export function RolePlate({ role }) {
  return <span className={`plate ${roleClass[role] || "plate-quiet"}`}>{role}</span>;
}

const riskyActions = ["LOGIN_FAILED", "DELETE"];

export function ActionPlate({ action }) {
  return (
    <span className={`plate ${riskyActions.includes(action) ? "plate-none" : "plate-quiet"}`}>
      {action.replaceAll("_", " ")}
    </span>
  );
}
