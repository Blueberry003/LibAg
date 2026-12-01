import { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import AuthShell from "../components/AuthShell";
import Notice from "../components/Notice";
import { getErrorMessage } from "../lib/errors";

// Quick-fill buttons for demos. Delete this array and the block below to remove them.
const demoAccounts = [
  { label: "Admin", email: "admin@libag.test", password: "admin123" },
  { label: "Librarian", email: "librarian@libag.test", password: "librarian123" },
  { label: "Borrower", email: "borrower@libag.test", password: "borrower123" }
];

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user) return <Navigate to="/" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      setLoading(true);
      setError("");
      await login(form.email, form.password);
      navigate("/");
    } catch (err) {
      setError(getErrorMessage(err, "Unable to log in."));
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthShell title="Log in">
      <form onSubmit={handleSubmit} className="space-y-4">
        {params.get("expired") && !error && (
          <Notice>Your session ended. Please log in again.</Notice>
        )}
        <Notice tone="error">{error}</Notice>

        <div>
          <label htmlFor="email" className="label">Email</label>
          <input
            id="email"
            type="email"
            autoComplete="username"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="password" className="label">Password</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            className="input"
          />
        </div>

        <button type="submit" disabled={loading} className="btn btn-primary w-full">
          {loading ? "Logging in..." : "Login"}
        </button>

        <p>
          No account yet?{" "}
          <Link to="/register" className="font-semibold text-enamel underline underline-offset-4">Register</Link>
        </p>
      </form>

      <div className="mt-8 border-t border-line pt-4">
        <p className="mb-2 text-sm font-semibold text-ink-soft">Demo accounts</p>
        <div className="flex flex-wrap gap-2">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => setForm({ email: account.email, password: account.password })}
              className="btn btn-sm"
            >
              {account.label}
            </button>
          ))}
        </div>
      </div>
    </AuthShell>
  );
}
