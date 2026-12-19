import { useCallback, useEffect, useMemo, useState, useRef } from "react";
import { toast } from "sonner";
import { BellRing, KeyRound, Users } from "lucide-react";
import { SessionDialog } from "./SessionDialog";
import { LockedSignOut } from "./LockedSignOut";
import { errMsg } from "@/lib/api";
import { TableLockDialog } from "./TableLockDialog";
import { MenuGrid } from "@/pages/device/MenuGrid";
import { Cart } from "@/pages/device/ServicePanel";
import { ServiceDialog } from "@/pages/device/ServiceDialog";
import { TableWaiting } from "./TableWaiting";
import { useInterval } from "@/lib/realtime";

export const StaffOrder = ({ api, restaurantId, menu, currency, tables, brand, reqVersion, onTable }) => {
  const tableKey = `ts_table_${restaurantId}`;
  const [tableId, setTableIdState] = useState(() => localStorage.getItem(tableKey) || "");
  const [lockOpen, setLockOpen] = useState(false);
  const setTableId = (id) => {
    if (tableId && tableId !== id) api.post("/staff/sessions/end", { table_id: tableId }).catch(() => {});
    localStorage.setItem(tableKey, id);
    setTableIdState(id);
  };
  const [session, setSession] = useState(undefined);
  const [peopleOpen, setPeopleOpen] = useState(false);
  const [sessionBusy, setSessionBusy] = useState(false);
  const keepSession = useRef(false);
  useEffect(() => {
    if (keepSession.current) {
      keepSession.current = false;
      return;
    }
    setSession(undefined);
    if (!tableId) return;
    api.get("/staff/sessions/current", { params: { table_id: tableId } }).then(({ data }) => setSession(data || null)).catch(() => {});
  }, [api, tableId]);
  const saveSession = async (call, thenNames = false) => {
    setSessionBusy(true);
    try {
      setSession((await call()).data);
      setPeopleOpen(thenNames);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setSessionBusy(false);
    }
  };
  const [cart, setCart] = useState({});
  const [service, setService] = useState(null);
  const [busy, setBusy] = useState(false);
  const available = useMemo(() => ({ ...menu, items: menu.items.filter((i) => i.available) }), [menu]);
  const table = tables.find((t) => t.id === tableId);
  useEffect(() => {
    onTable?.(table ? table.id : "");
  }, [onTable, table]);
  const [waiting, setWaiting] = useState([]);
  const loadWaiting = useCallback(async () => {
    if (!tableId) return setWaiting([]);
    try {
      const { data } = await api.get("/staff/requests", { params: { scope: "open", table_id: tableId } });
      setWaiting(data);
    } catch {
      // keep last list on a failed refresh
    }
  }, [api, tableId]);
  useEffect(() => {
    loadWaiting();
  }, [loadWaiting, reqVersion]);
  useInterval(loadWaiting, 20000);

  const cancel = async (req) => {
    try {
      const { data } = await api.post(`/staff/requests/${req.id}/cancel`);
      toast.success(data.status === "cancelled" ? "Cancelled" : "Cancel request sent to the desk");
      loadWaiting();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const send = async (body) => {
    if (!table) {
      toast.error("No table set. Please ask a member of staff.");
      return false;
    }
    setBusy(true);
    try {
      await api.post("/staff/requests", { ...body, table_id: tableId });
      toast.success(`Sent to the desk for Table ${table.number}`);
      setService(null);
      loadWaiting();
      return true;
    } catch (e) {
      toast.error(errMsg(e));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendOrder = async (note, person_ids = []) => {
    const items = Object.entries(cart).filter(([id, q]) => q > 0 && available.items.some((i) => i.id === id && !i.sold_out)).map(([item_id, quantity]) => ({ item_id, quantity }));
    if (await send({ type: "order", items, note, person_ids })) {
      setCart({});
      return true;
    }
    return false;
  };

  return (
    <div className="rounded-3xl glass-panel rise-in" data-testid="staff-order">
      <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1fr)_340px] lg:grid-rows-[minmax(0,1fr)] lg:h-[calc(100dvh-190px)] lg:min-h-[480px]">
        <div className="lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain no-scrollbar" data-testid="menu-scroll">
      <div className="flex flex-wrap items-center gap-3 px-4 sm:px-6 pt-5" data-testid="table-bar">
        <span className="h-11 px-5 rounded-full glass font-semibold text-lg grid place-items-center" data-testid="current-table">
          {table ? `Table ${table.number}` : "No table set"}
        </span>
        <button onClick={() => setLockOpen(true)} data-testid="change-table-button"
          className="h-11 px-4 rounded-full glass text-sm font-medium flex items-center gap-2">
          <KeyRound className="h-4 w-4" /> {table ? "Change table" : "Set table"}
        </button>
        {session && (
          <LockedSignOut api={api} onSignOut={() => setPeopleOpen(true)} Icon={Users} testid="session-people-button"
            label={`${session.people.length} ${session.people.length === 1 ? "person" : "people"}`}
            description="Enter the Restaurant ID to change the people at this table."
            className="h-11 px-4 rounded-full glass text-sm font-medium flex items-center gap-2" />
        )}
        <button onClick={() => send({ type: "waiter" })} disabled={busy} data-testid="request-waiter-button"
          className="h-11 px-5 rounded-full glass-ink glass-green font-semibold flex items-center gap-2 disabled:opacity-50">
          <BellRing className="h-4 w-4" /> Request waiter
        </button>
      </div>
          <MenuGrid menu={available} currency={currency} cart={cart} setCart={setCart} brand={brand} onService={setService} />
        </div>
        <aside className="p-6 lg:pl-0 lg:min-h-0 lg:overflow-y-auto lg:overscroll-contain no-scrollbar" data-testid="orders-scroll">
          <Cart menu={available} currency={currency} cart={cart} setCart={setCart} onSendOrder={sendOrder} busy={busy} brand={brand} people={session?.mode === "person" && session.people.some((x) => !/^Person \d+$/.test(x.name)) ? session.people : null} />
          <TableWaiting reqs={waiting} currency={currency} onCancel={cancel} />
        </aside>
      </div>
      <ServiceDialog type={service} onClose={() => setService(null)} onSend={send} busy={busy} brand={brand} />
      <SessionDialog open={!!table && (session === null || peopleOpen)} session={session} tableNumber={table?.number} busy={sessionBusy} brand={brand}
        onClose={() => setPeopleOpen(false)}
        tables={tables} tableId={tableId}
        onStart={(body) => saveSession(async () => {
          const res = await api.post("/staff/sessions", body);
          if (body.table_id !== tableId) {
            keepSession.current = true;
            setTableId(body.table_id);
          }
          return res;
        }, true)}
        onSave={(body) => saveSession(() => api.put(`/staff/sessions/${session.id}`, body))} />
      <TableLockDialog open={lockOpen} onOpenChange={setLockOpen} api={api} tables={tables} current={tableId} onPicked={setTableId} />
    </div>
  );
};
