import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Pencil } from "lucide-react";
import { clock, errMsg, money, price } from "@/lib/api";
import { SessionDialog } from "./SessionDialog";
import { SessionOrdersDialog } from "./SessionOrdersDialog";
import { STATUS } from "@/lib/requestMeta";
import { useInterval } from "@/lib/realtime";

const total = (orders) => orders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.items.reduce((x, i) => x + i.price * i.quantity, 0), 0);
const day = (iso) => new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });

const Order = ({ o, person, currency }) => {
  const others = (o.people || []).filter((p) => p.id !== person?.id).map((p) => p.name);
  return (
    <div className={`text-sm ${["pending", "accepted", "in_progress"].includes(o.status) ? "bg-emerald-100 text-emerald-950 rounded-md px-2 py-1 -mx-2" : ""}`} data-testid={`session-order-${o.id}`}>
      <div className="flex justify-between gap-2 text-xs opacity-60">
        <span>{clock(o.created_at)}{others.length > 0 && ` · with ${others.join(", ")}`}</span>
        <span className={o.status === "cancelled" ? "text-red-600 font-semibold opacity-100" : ""}>{STATUS[o.status]?.label}</span>
      </div>
      {o.items.map((i) => (
        <div key={i.item_id} className={`flex gap-2 ${o.status === "cancelled" ? "line-through opacity-50" : ""}`}>
          <span className="w-8 shrink-0 font-semibold font-mono-d">{i.quantity}×</span>
          <span className="flex-1 min-w-0">{i.name}</span>
          <span className="tabular-nums font-mono-d">{price(i.price * i.quantity, currency)}</span>
        </div>
      ))}
    </div>
  );
};

const Group = ({ title, orders, person, currency, testid }) => (
  <div className="border-t border-dashed border-current/20 pt-3 mt-3" data-testid={testid}>
    <div className="flex justify-between gap-2 font-semibold">
      <span className="min-w-0 truncate">{title}</span>
      <span className="tabular-nums">{money(total(orders), currency)}</span>
    </div>
    <div className="space-y-2 mt-2">
      {orders.map((o) => <Order key={o.id} o={o} person={person} currency={currency} />)}
      {!orders.length && <div className="text-sm opacity-60">No orders yet.</div>}
    </div>
  </div>
);

const SessionCard = ({ s, currency, dark, onEdit, onEditOrders }) => {
  const here = new Set(s.people.map((p) => p.id));
  const loose = (o) => !(o.people || []).some((p) => here.has(p.id));
  return (
  <div className={`border rounded-lg p-4 shadow-sm ${dark ? "bg-[#1c1d19] text-stone-100 border-white/15" : "bg-white text-[#18181b] border-[#d4d4d8]"}`} data-testid={`session-card-${s.id}`}>
    <div className="flex items-center justify-between gap-2">
      <span className="text-xl font-bold">Table {s.table_number}</span>
      <button onClick={() => onEdit(s)} aria-label="Edit people" data-testid={`session-edit-${s.id}`}
        className="ml-auto h-9 px-3 rounded-full border border-current/25 text-xs font-semibold flex items-center gap-1.5 opacity-80 hover:opacity-100 transition-opacity">
        <Pencil className="h-3.5 w-3.5" /> Edit
      </button>
      {s.mode === "person" && s.orders.length > 0 && (
        <button onClick={() => onEditOrders(s)} data-testid={`session-edit-orders-${s.id}`}
          className="h-9 px-3 rounded-full border border-current/25 text-xs font-semibold flex items-center gap-1.5 opacity-80 hover:opacity-100 transition-opacity whitespace-nowrap">
          <Pencil className="h-3.5 w-3.5" /> Edit order
        </button>
      )}
      <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${s.ended_at ? "opacity-60 border-current/30" : "bg-emerald-100 text-emerald-800 border-emerald-300"}`} data-testid={`session-state-${s.id}`}>{s.ended_at ? "Ended" : "Open"}</span>
    </div>
    <div className="text-xs opacity-60 mt-2" data-testid={`session-time-${s.id}`}>
      Started {day(s.started_at)} {clock(s.started_at)}{s.ended_at && ` · ended ${clock(s.ended_at)}`}
    </div>
    <div className="text-sm mt-1" data-testid={`session-people-${s.id}`}>
      <span className="font-semibold">{s.people.length} {s.people.length === 1 ? "person" : "people"}</span>
      <span className="opacity-60"> · {s.mode === "person" ? "by person" : "all together"}</span>
      <div className="opacity-70">{s.people.map((p) => p.name).join(", ")}</div>
    </div>
    {s.mode === "person" && s.people.map((p) => (
      <Group key={p.id} title={p.name} person={p} currency={currency} testid={`session-person-${p.id}`}
        orders={s.orders.filter((o) => (o.people || []).some((x) => x.id === p.id))} />
    ))}
    {(s.mode === "together" || s.orders.some(loose)) && (
      <Group title={s.mode === "together" ? "Table orders" : "Whole table"} currency={currency} testid={`session-table-${s.id}`}
        orders={s.orders.filter((o) => s.mode === "together" || loose(o))} />
    )}
    <div className="border-t border-current/20 mt-3 pt-3 flex justify-between font-bold">
      <span>Total</span><span className="tabular-nums" data-testid={`session-total-${s.id}`}>{money(total(s.orders), currency)}</span>
    </div>
  </div>
);
};

const FILTERS = [["all", "All"], ["active", "Active"], ["inactive", "Inactive"]];

export const Sessions = ({ api, currency, dark, brand }) => {
  const [rows, setRows] = useState(null);
  const [show, setShow] = useState("all");
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [ordersOf, setOrdersOf] = useState(null);
  const saveOrders = async (changes) => {
    setBusy(true);
    try {
      for (const c of changes) await api.put(`/staff/requests/${c.id}/people`, { person_ids: c.person_ids });
      setOrdersOf(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const save = async (body) => {
    setBusy(true);
    try {
      await api.put(`/staff/sessions/${editing.id}`, body);
      setEditing(null);
      load();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusy(false);
    }
  };
  const load = useCallback(async () => {
    try {
      setRows((await api.get("/staff/sessions")).data);
    } catch {
      // keep the last list on a failed refresh
    }
  }, [api]);
  useEffect(() => {
    load();
  }, [load]);
  useInterval(load, 15000);

  if (!rows) return <div className="text-sm opacity-60 py-10">Loading…</div>;
  const shown = rows.filter((s) => show === "all" || (show === "active") === !s.ended_at);
  return (
    <div className="space-y-5">
      <div className={`flex w-fit rounded-full p-1 border ${dark ? "border-white/10 bg-black/30" : "border-[var(--line)] bg-[#ececee]"}`} data-testid="sessions-filter">
        {FILTERS.map(([k, l]) => (
          <button key={k} onClick={() => setShow(k)} aria-pressed={show === k} data-testid={`sessions-filter-${k}`}
            className={`px-4 h-9 rounded-full text-sm font-medium transition-colors ${show === k ? (dark ? "bg-[#3a3a40] text-white font-semibold ring-1 ring-white/10" : "bg-white text-[#18181b] font-semibold ring-1 ring-black/10") : (dark ? "text-stone-400 hover:text-white" : "text-[var(--muted)] hover:text-[#18181b]")}`}>{l}</button>
        ))}
      </div>
      {!shown.length && <div className="text-sm opacity-60 py-10" data-testid="sessions-empty">{rows.length ? "No sessions here." : "No sessions yet. A session starts when a table menu is turned on."}</div>}
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start" data-testid="sessions-list">
        {shown.map((s) => <SessionCard key={s.id} s={s} currency={currency} dark={dark} onEdit={setEditing} onEditOrders={setOrdersOf} />)}
      </div>
      <SessionOrdersDialog session={ordersOf} busy={busy} brand={brand} onSave={saveOrders} onClose={() => setOrdersOf(null)} />
      <SessionDialog open={!!editing} session={editing} busy={busy} brand={brand} allowRemove onSave={save} onClose={() => setEditing(null)} />
    </div>
  );
};
