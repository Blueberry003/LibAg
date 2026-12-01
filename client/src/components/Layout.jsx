import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, BookOpen, Tags, ArrowLeftRight, Bookmark,
  FileText, Users, ScrollText, LogOut, Menu, X
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

const ALL = ["admin", "librarian", "borrower"];
const STAFF = ["admin", "librarian"];

const links = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, roles: STAFF },
  { to: "/books", label: "Books", icon: BookOpen, roles: ALL },
  { to: "/catalog", label: "Categories & Authors", icon: Tags, roles: STAFF },
  { to: "/borrowings", label: "Borrowings", icon: ArrowLeftRight, roles: ALL },
  { to: "/reservations", label: "Reservations", icon: Bookmark, roles: ALL },
  { to: "/reports", label: "Reports", icon: FileText, roles: STAFF },
  { to: "/users", label: "Users", icon: Users, roles: ["admin"] },
  { to: "/audit-logs", label: "Audit Logs", icon: ScrollText, roles: ["admin"] }
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);

  // Close the phone menu after navigating, or on Escape
  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event) => event.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <div className="min-h-screen md:flex">
      <a href="#main" className="skip-link">Skip to content</a>

      <div
        onClick={() => setOpen(false)}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-ink/60 transition-opacity duration-200 md:hidden print:hidden ${
          open ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      />

      <aside
        id="site-menu"
        className={`on-rail fixed inset-y-0 left-0 z-40 flex w-72 flex-col overflow-y-auto bg-rail p-4 text-surface transition-[transform,visibility] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] md:sticky md:top-0 md:h-screen md:w-64 md:shrink-0 md:translate-x-0 print:hidden ${
          open ? "translate-x-0" : "-translate-x-full max-md:invisible"
        }`}
      >
        <div className="mb-6 flex items-start justify-between gap-2">
          <div>
            <p className="font-display text-4xl font-bold leading-none">LibAg</p>
            <p className="mt-1 text-sm text-rail-text">Library Access and Governance System</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Close menu"
            className="rounded-[10px] p-2 text-rail-text hover:bg-rail-hover md:hidden"
          >
            <X size={22} aria-hidden="true" />
          </button>
        </div>

        <nav aria-label="Main" className="flex flex-col gap-1">
          {links
            .filter((link) => link.roles.includes(user.role))
            .map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className="nav-link">
                <Icon size={20} aria-hidden="true" />
                {label}
              </NavLink>
            ))}
        </nav>

        <div className="mt-8 border-t border-rail-hover pt-4 md:mt-auto">
          <p className="font-semibold">{user.full_name}</p>
          <p className="mb-3 text-sm capitalize text-rail-text">{user.role}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="btn btn-sm w-full border-rail-text bg-transparent text-surface hover:bg-rail-hover"
          >
            <LogOut size={18} aria-hidden="true" />
            Logout
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 bg-rail px-4 text-surface md:hidden print:hidden">
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open menu"
            aria-expanded={open}
            aria-controls="site-menu"
            className="on-rail -ml-2 rounded-[10px] p-2 hover:bg-rail-hover"
          >
            <Menu size={26} aria-hidden="true" />
          </button>
          <span className="font-display text-3xl font-bold leading-none">LibAg</span>
        </header>

        <main id="main" className="px-4 py-6 md:px-8 md:py-8 lg:px-10">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
