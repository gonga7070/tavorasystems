import { useCallback, useEffect, useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { LockedSignOut } from "@/components/LockedSignOut";
import { restApi, clearToken, getToken, signOut as signOutWithUndo, errMsg } from "@/lib/api";
import { toast } from "sonner";
import { useInterval, useRealtime } from "@/lib/realtime";
import { Power } from "lucide-react";
import { StaffOrder } from "@/components/StaffOrder";
import { Logo } from "@/pages/admin/AdminHome";
import { useMenuTheme } from "@/lib/theme";

export default function RestaurantDashboard() {
  const nav = useNavigate();
  const [data, setData] = useState(null);
  useMenuTheme(data?.restaurant?.menu_theme);

  const retry = useRef(null);
  useEffect(() => () => clearTimeout(retry.current), []);
  const load = useCallback(async () => {
    try {
      const res = await restApi.get("/staff/overview");
      setData(res.data);
    } catch (e) {
      const code = e?.response?.status;
      if (code === 403) toast.error(errMsg(e));
      if (code === 403 || (code === 401 && !getToken("restaurant"))) {
        clearToken("restaurant");
        nav("/restaurant/login", { replace: true });
      } else if (code === 401) {
        clearTimeout(retry.current);
        retry.current = setTimeout(load, 3000);
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav]);

  useEffect(() => {
    if (!getToken("restaurant")) {
      nav("/restaurant/login", { replace: true });
      return;
    }
    load();
  }, [load, nav]);
  useInterval(load, 30000);
  const [reqVersion, setReqVersion] = useState(0);
  const [menuTable, setMenuTable] = useState("");
  const [off, setOffState] = useState(() => localStorage.getItem("menu_off") === "1");
  const setOff = (v) => {
    localStorage.setItem("menu_off", v ? "1" : "0");
    setOffState(v);
  };
  useRealtime("restaurant", useCallback((m) => {
    if (m.type === "menu.updated") load();
    if (m.type?.startsWith("request.")) setReqVersion((v) => v + 1);
  }, [load]), !!data, load, off ? "table:" : `table:${menuTable}`);

  if (!data) return <div className="min-h-screen grid place-items-center text-[var(--muted)]">Loading…</div>;
  const r = data.restaurant;
  const signOut = async () => {
    if (menuTable && !off) await restApi.post("/staff/sessions/end", { table_id: menuTable }).catch(() => {});
    signOutWithUndo("restaurant");
    nav("/restaurant/login");
  };

  const turnOff = () => {
    if (menuTable) restApi.post("/staff/sessions/end", { table_id: menuTable }).catch(() => {});
    setOff(true);
  };

  if (off) {
    return (
      <div className="min-h-screen glass-scene grid place-items-center px-6" style={{ "--tint": "var(--btn)" }} data-testid="menu-off-screen">
        <div className="flex flex-col items-center gap-6 text-center">
          <div className="text-sm text-[var(--muted)]" data-testid="menu-off-label">Menu is off</div>
          <button onClick={() => setOff(false)} data-testid="menu-activate-button"
            className="h-16 px-10 rounded-full glass text-lg font-semibold flex items-center gap-3 transition-transform active:scale-95">
            <Power className="h-5 w-5" /> Activate
          </button>
          <LockedSignOut api={restApi} onSignOut={signOut}
            className="h-11 px-5 rounded-full glass text-sm font-medium flex items-center gap-2 transition-transform active:scale-95" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen glass-scene" style={{ "--tint": "var(--btn)" }}>
      <header className="glass-panel !border-x-0 !border-t-0 sticky top-0 z-20">
        <div className="max-w-[1500px] mx-auto px-5 sm:px-8 py-4 flex items-center gap-4">
          <Logo r={r} size="h-11 w-11" />
          <div className="flex-1 min-w-0">
            <div className="font-display font-semibold text-xl truncate" data-testid="restaurant-dashboard-name">{r.name}</div>
            {r.tagline && <div className="text-xs text-[var(--muted)]">{r.tagline}</div>}
          </div>
        </div>
      </header>
      <main className="max-w-[1500px] mx-auto px-5 sm:px-8 py-8">
        <StaffOrder api={restApi} restaurantId={r.id} menu={data.menu} currency={r.currency} tables={data.tables} brand="var(--btn)" reqVersion={reqVersion} onTable={setMenuTable} />
      </main>
      <footer className="max-w-[1500px] mx-auto px-5 sm:px-8 pb-8 flex justify-center items-center gap-6">
        <LockedSignOut api={restApi} onSignOut={turnOff} label="Turn off" Icon={Power} testid="menu-off-button"
          description="Enter the Restaurant ID to turn this menu off." />
        <LockedSignOut api={restApi} onSignOut={signOut} />
      </footer>
    </div>
  );
}
