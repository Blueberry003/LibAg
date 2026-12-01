// MySQL dates arrive as plain strings ("2026-11-24" or "2026-11-24 19:42:54").
// Parse them as local wall-clock values so they never shift by a day.
export function parseDbDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const text = String(value);
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (dateOnly) return new Date(+dateOnly[1], +dateOnly[2] - 1, +dateOnly[3]);
  const parsed = new Date(text.replace(" ", "T"));
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const dateFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short", year: "numeric" });
const shortFormat = new Intl.DateTimeFormat("en-PH", { day: "numeric", month: "short" });
const dateTimeFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short" });
const pesoFormat = new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" });

export function fmtDate(value) {
  const d = parseDbDate(value);
  return d ? dateFormat.format(d) : "-";
}

export function fmtShort(value) {
  const d = parseDbDate(value);
  return d ? shortFormat.format(d) : "-";
}

export function fmtDateTime(value) {
  const d = parseDbDate(value);
  return d ? dateTimeFormat.format(d) : "-";
}

export function peso(value) {
  return pesoFormat.format(Number(value) || 0);
}

// Whole days from today to the given date (negative when the date has passed)
export function daysFromToday(value) {
  const d = parseDbDate(value);
  if (!d) return 0;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((target - today) / 86400000);
}

export function monthLabel(yearMonth) {
  const [year, month] = String(yearMonth).split("-").map(Number);
  return new Intl.DateTimeFormat("en-PH", { month: "short" }).format(new Date(year, month - 1, 1));
}
