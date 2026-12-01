import { useState } from "react";
import { Link } from "react-router-dom";
import api from "../services/api";
import AuthShell from "../components/AuthShell";
import Notice from "../components/Notice";
import { getErrorMessage } from "../lib/errors";

export default function Register() {
  const [form, setForm] = useState({ full_name: "", email: "", password: "" });
  const [message, setMessage] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    try {
      const res = await api.post("/auth/register", form);
      setMessage({ tone: "ok", text: res.data.message });
      setForm({ full_name: "", email: "", password: "" });
    } catch (err) {
      setMessage({ tone: "error", text: getErrorMessage(err, "Unable to register.") });
    }
  }

  return (
    <AuthShell title="Create account">
      <form onSubmit={handleSubmit} className="space-y-4">
        {message && <Notice tone={message.tone}>{message.text}</Notice>}

        <div>
          <label htmlFor="full_name" className="label">Full name</label>
          <input id="full_name" required value={form.full_name} autoComplete="name"
            onChange={(e) => setForm({ ...form, full_name: e.target.value })} className="input" />
        </div>
        <div>
          <label htmlFor="reg_email" className="label">Email</label>
          <input id="reg_email" type="email" required value={form.email} autoComplete="email"
            onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" />
        </div>
        <div>
          <label htmlFor="reg_password" className="label">Password (min 6 characters)</label>
          <input id="reg_password" type="password" required minLength={6} value={form.password} autoComplete="new-password"
            onChange={(e) => setForm({ ...form, password: e.target.value })} className="input" />
        </div>

        <button type="submit" className="btn btn-primary w-full">Register</button>

        <p>
          Already have an account?{" "}
          <Link to="/login" className="font-semibold text-enamel underline underline-offset-4">Login</Link>
        </p>
      </form>
    </AuthShell>
  );
}
