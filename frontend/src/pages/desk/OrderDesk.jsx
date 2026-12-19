import { useCallback, useEffect, useState, useRef } from "react";
import { History, LogOut, Sun, Moon } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useMenuTheme } from "@/lib/theme";
import { deskApi as restApi, clearToken, getToken, signOut, errMsg } from "@/lib/api";
import { toast } from "sonner";
import { useInterval } from "@/lib/realtime";
import { RequestBoard } from "@/components/RequestBoard";
import { Sessions } from "@/components/Sessions";
import { StaffMenu } from "@/components/StaffMenu";
import { WaiterTables } from "@/components/WaiterTables";
import { OrderHistory } from "@/components/OrderHistory";
import { Logo } from "@/pages/admin/AdminHome";

export default function OrderDesk() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  const [now, setNow] = useState(new Date());
  const [view, setView] = useState("orders");
  const [historyOpen, setHistoryOpen] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem("ts_desk_theme") || "light");
  useMenuTheme(theme);
  const toggleTheme = () => {
    const t = theme === "dark" ? "light" : "dark";
    localStorage.setItem("ts_desk_theme", t);
    setTheme(t);
  };

  const retry = useRef(null);
  useEffect(() => () => clearTimeout(retry.current), []);
  const load = useCallback(async () => {
    try {
      const res = await restApi.get("/staff/overview");
      setData(res.data);
    } catch (e) {
      const code = e?.response?.status;
      if (code === 403) toast.error(errMsg(e));
      if (code === 403 || (code === 401 && !getToken("desk"))) {
        clearToken("desk");
        nav("/restaurant/login?next=/desk", { replace: true });
      } else if (code === 401) {
        clearTimeout(retry.current);
        retry.current = setTimeout(load, 3000);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  useEffect(() => {
    if (!getToken("desk")) {
      nav("/restaurant/login?next=/desk", { replace: true });
      return;
    }
    load();
  }, [load, nav]);
  useInterval(() => {
    setNow(new Date());
    load();
  }, 30000);

  if (!data) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  const r = data.restaurant;
  const waiterByTable = {};
  data.waiters.forEach((w) => w.table_ids.forEach((t) => { waiterByTable[t] = w.name; }));

  return (
    <div className="kiosk min-h-screen bg-[var(--paper)]" data-testid="order-desk">
      <header className="flex items-center gap-3 sm:gap-4 px-4 sm:px-6 py-3 sm:py-4 bg-white border-b border-[var(--line)]">
        <Logo r={r} size="h-11 w-11" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-lg sm:text-xl truncate" data-testid="order-desk-restaurant-name">{r.name}</div>
          <div className="text-xs text-[var(--muted)] truncate">Order Desk · all tables</div>
        </div>
        <div className="text-xl sm:text-3xl font-semibold tabular-nums whitespace-nowrap">{now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
        <button onClick={() => setHistoryOpen(true)} aria-label="Order history" className="sm:ml-4 h-10 px-3 shrink-0 rounded-full border border-[var(--line)] flex items-center gap-2 text-sm font-medium hover:text-[var(--accent)]" data-testid="order-history-button">
          <History className="h-4 w-4" /> <span className="hidden md:inline whitespace-nowrap">Order history</span>
        </button>
        <OrderHistory api={restApi} currency={r.currency} open={historyOpen} onOpenChange={setHistoryOpen} />
        <button onClick={toggleTheme} className="sm:ml-2 h-10 w-10 shrink-0 rounded-full border border-[var(--line)] grid place-items-center hover:text-[var(--accent)]" data-testid="desk-theme-toggle" aria-label="Switch light or dark mode">
          {theme === "dark" ? <Moon className="h-5 w-5" /> : <Sun className="h-5 w-5" />}
        </button>
        <button onClick={() => { signOut("desk"); nav("/restaurant/login?next=/desk"); }} aria-label="Sign out" className="sm:ml-2 shrink-0 h-10 px-2 sm:px-3 rounded-full flex items-center gap-2 text-sm whitespace-nowrap hover:text-[var(--accent)]" data-testid="order-desk-logout-button">
          <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">Sign out</span>
        </button>
      </header>
      <main className="p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3 sm:gap-5 mb-5">
          <div className={`flex gap-1 p-1 rounded-full border border-[var(--line)] w-fit ${theme === "dark" ? "bg-black/30" : "bg-[#ececee]"}`}>
            {[["orders", "Orders"], ["sessions", "Sessions"], ["menu", "Menu"], ["tables", "Tables"]].map(([k, l]) => (
              <button key={k} onClick={() => setView(k)} data-testid={`desk-view-${k}`}
                className={`h-10 px-4 sm:px-6 rounded-full text-sm font-semibold transition-colors ${view === k ? (theme === "dark" ? "bg-[#3a3a40] text-white ring-1 ring-white/10" : "bg-white text-[#18181b] ring-1 ring-black/10") : (theme === "dark" ? "text-stone-400 hover:text-white" : "text-[var(--muted)] hover:text-[#18181b]")}`}>{l}</button>
            ))}
          </div>
          <span className="text-sm text-[var(--muted)] whitespace-nowrap" data-testid="desk-restaurant-id">ID: <span className="font-semibold tabular-nums">{r.code}</span></span>
        </div>
        <div className={view === "orders" ? "" : "hidden"}>
          <RequestBoard api={restApi} kind="desk" tables={data.tables} currency={r.currency} waiters={data.waiters} waiterByTable={waiterByTable} dark={theme === "dark"} onAuthLost={load} onMenuUpdated={load} />
        </div>
        {view === "sessions" && <Sessions api={restApi} currency={r.currency} dark={theme === "dark"} brand="var(--accent)" />}
        {view === "menu" && <StaffMenu api={restApi} menu={data.menu} currency={r.currency} onChanged={load} dark={theme === "dark"} menuTheme={r.menu_theme || "light"} />}
        {view === "tables" && <WaiterTables api={restApi} waiters={data.waiters} tables={data.tables} activeIds={data.active_table_ids} onChanged={load} dark={theme === "dark"} />}
      </main>
    </div>
  );
}
