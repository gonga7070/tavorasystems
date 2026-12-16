import { useEffect, useState } from "react";
import { NavLink, Link, Outlet, useNavigate } from "react-router-dom";
import { Store, LogOut, Home, Settings, Sun, Moon } from "lucide-react";
import { adminApi, clearToken, getToken, signOut } from "@/lib/api";
import { useMenuTheme } from "@/lib/theme";

const navCls = ({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors ${isActive ? "bg-[var(--paper)] font-semibold" : "hover:bg-[var(--paper)]"}`;

export default function AdminLayout() {
  const nav = useNavigate();
  const [admin, setAdmin] = useState(null);
  const [theme, setThemeState] = useState(() => localStorage.getItem("ts_admin_theme") || "light");
  useMenuTheme(theme);
  const setTheme = (t) => {
    localStorage.setItem("ts_admin_theme", t);
    setThemeState(t);
  };

  useEffect(() => {
    if (!getToken("admin")) {
      nav("/admin/login", { replace: true });
      return;
    }
    adminApi.get("/auth/me").then(({ data }) => {
      if (data.role !== "admin") throw new Error("not admin");
      setAdmin(data.admin);
    }).catch(() => {
      clearToken("admin");
      nav("/admin/login", { replace: true });
    });
  }, [nav]);

  const logout = () => {
    signOut("admin");
    nav("/admin/login");
  };

  if (!admin) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;

  return (
    <div className="min-h-screen flex bg-[var(--paper)]">
      <aside className="hidden md:flex w-60 shrink-0 flex-col bg-white border-r border-[var(--line)] p-5 sticky top-0 h-screen">
        <div className="flex items-center gap-2">
          <span className="font-display font-semibold">Tavora Systems</span>
        </div>
        <div className="text-[10px] uppercase tracking-[0.2em] text-[var(--muted)] mt-10 mb-3">Platform</div>
        <NavLink to="/admin" end data-testid="admin-nav-restaurants" className={navCls}>
          <Store className="h-4 w-4" /> Restaurants
        </NavLink>
        <NavLink to="/admin/settings" data-testid="admin-nav-settings" className={navCls}>
          <Settings className="h-4 w-4" /> Settings
        </NavLink>
        <div className="mt-auto border-t border-[var(--line)] pt-4">
          <div className="text-xs text-[var(--muted)]">Signed in as</div>
          <div className="text-sm truncate" data-testid="admin-email">{admin.name}</div>
          <button onClick={logout} data-testid="admin-logout-button" className="mt-3 flex items-center gap-2 text-sm hover:text-[var(--accent)] transition-colors">
            <LogOut className="h-4 w-4" /> Sign out
          </button>
        </div>
      </aside>
      <div className="flex-1 min-w-0">
        <div className="md:hidden flex items-center justify-between px-5 py-4 bg-white border-b border-[var(--line)]">
          <span className="font-display font-semibold">Tavora Systems</span>
          <span className="flex items-center gap-1"><button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="h-10 w-10 shrink-0 rounded-full border border-[var(--line)] grid place-items-center hover:text-[var(--accent)]" aria-label="Toggle light or dark mode" data-testid="admin-theme-toggle-mobile">{theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}</button><Link to="/admin/settings" aria-label="Settings" className="h-10 w-10 grid place-items-center" data-testid="settings-mobile-button"><Settings className="h-4 w-4" /></Link><Link to="/" aria-label="Home" className="h-10 w-10 grid place-items-center" data-testid="home-mobile-button"><Home className="h-4 w-4" /></Link><button onClick={logout} aria-label="Sign out" className="h-10 w-10 grid place-items-center" data-testid="admin-logout-mobile-button"><LogOut className="h-4 w-4" /></button></span>
        </div>
        <div className="hidden md:flex justify-end items-center gap-4 px-10 pt-6">
          <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="h-10 w-10 shrink-0 rounded-full border border-[var(--line)] grid place-items-center hover:text-[var(--accent)]" aria-label="Toggle light or dark mode" data-testid="admin-theme-toggle">{theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}</button>
          <Link to="/" className="flex items-center gap-2 text-sm hover:text-[var(--accent)]" data-testid="home-button"><Home className="h-4 w-4" /> Home</Link>
        </div>
        <main className="p-5 sm:p-8 lg:p-10 max-w-[1400px]"><Outlet context={{ admin, setAdmin, theme, setTheme }} /></main>
      </div>
    </div>
  );
}
