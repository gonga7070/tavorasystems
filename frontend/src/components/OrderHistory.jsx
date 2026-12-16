import { useEffect, useMemo, useState } from "react";
import { CalendarDays, History, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { clock, errMsg, money } from "@/lib/api";
import { STATUS } from "@/lib/requestMeta";

const FILTERS = [["all", "All"], ["completed", "Delivered"], ["cancelled", "Cancelled"]];
const total = (r) => (r.items || []).reduce((s, i) => s + i.price * i.quantity, 0);
const dayLabel = (iso) => new Date(iso).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" });
const dayKey = (d) => new Date(d).toDateString();

const DayPicker = ({ available, picked, setPicked }) => {
  const okDays = new Set(available);
  const [month, setMonth] = useState(new Date());
  const inMonth = (d) => d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear();
  const monthDays = available.map((k) => new Date(k)).filter(inMonth);
  const monthPicked = monthDays.length > 0 && monthDays.every((d) => picked.some((x) => dayKey(x) === dayKey(d)));
  const toggleMonth = () => setPicked(monthPicked ? picked.filter((d) => !inMonth(d)) : [...picked.filter((d) => !inMonth(d)), ...monthDays]);
  const label = picked.length ? `${picked.length} day${picked.length > 1 ? "s" : ""} selected` : "All days";
  return (
    <div className="flex items-center gap-2">
      <Popover>
        <PopoverTrigger asChild>
          <button className="h-10 px-4 rounded-full border border-[var(--line)] flex items-center gap-2 text-sm font-medium" data-testid="history-calendar-button">
            <CalendarDays className="h-4 w-4" /> {label}
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0" data-testid="history-calendar">
          <Calendar mode="multiple" selected={picked} onSelect={(days) => setPicked(days || [])} month={month} onMonthChange={setMonth}
            fromDate={new Date(Date.now() - 45 * 86400000)} toDate={new Date()}
            disabled={(d) => !okDays.has(dayKey(d))} modifiers={{ hasOrders: (d) => okDays.has(dayKey(d)) }}
            modifiersClassNames={{ hasOrders: "font-bold" }} />
          <div className="px-3 pb-2">
            <button onClick={toggleMonth} disabled={!monthDays.length} data-testid="history-calendar-month"
              className="w-full h-9 rounded-full border border-[var(--line)] text-sm font-medium disabled:opacity-40">
              {monthPicked ? "Clear" : "Select all of"} {month.toLocaleDateString([], { month: "long" })}
            </button>
          </div>
          <p className="px-3 pb-3 text-xs opacity-60 max-w-[17rem]">Only days with orders can be picked. Tap several days to compare them.</p>
        </PopoverContent>
      </Popover>
      {picked.length > 0 && (
        <button onClick={() => setPicked([])} className="h-10 px-3 rounded-full text-sm flex items-center gap-1 opacity-70 hover:opacity-100" data-testid="history-calendar-clear">
          <X className="h-4 w-4" /> Show all
        </button>
      )}
    </div>
  );
};

const HistoryRow = ({ r, currency }) => (
  <div className="flex items-start gap-3 py-3 border-t border-[var(--line)] first:border-t-0" data-testid={`history-row-${r.id}`}>
    <span className="w-14 shrink-0 text-xs tabular-nums opacity-60 pt-0.5">{clock(r.created_at)}</span>
    <div className="flex-1 min-w-0">
      <div className="text-sm font-semibold">Table {r.table_number}{r.waiter_name && <span className="font-normal opacity-60"> · {r.waiter_name}</span>}</div>
      <div className="text-sm opacity-80 break-words">{r.title}</div>
    </div>
    <div className="text-right shrink-0 space-y-1">
      {r.items?.length > 0 && <div className="text-sm font-semibold tabular-nums">{money(total(r), currency)}</div>}
      <span className={`inline-block text-[11px] px-2 py-0.5 rounded-full border ${r.status === "cancelled" ? "bg-red-100 text-red-700 border-red-300" : STATUS[r.status]?.chip}`} data-testid={`history-status-${r.id}`}>{r.status === "completed" ? "Delivered" : STATUS[r.status]?.label}</span>
    </div>
  </div>
);

export const OrderHistory = ({ api, currency, open, onOpenChange }) => {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState([]);
  const [show, setShow] = useState("all");
  useEffect(() => {
    if (!open) return;
    setRows(null);
    setError("");
    setPicked([]);
    setShow("all");
    api.get("/staff/history", { params: { days: 30 } }).then((res) => setRows(res.data)).catch((e) => setError(errMsg(e)));
  }, [open, api]);

  const available = useMemo(() => [...new Set((rows || []).map((r) => dayKey(r.created_at)))], [rows]);
  const shownRows = useMemo(() => {
    const keys = new Set(picked.map(dayKey));
    return (rows || []).filter((r) => (!picked.length || keys.has(dayKey(r.created_at))) && (show === "all" || r.status === show));
  }, [rows, picked, show]);
  const days = useMemo(() => {
    const out = [];
    shownRows.forEach((r) => {
      const label = dayLabel(r.created_at);
      if (out.length && out[out.length - 1].label === label) out[out.length - 1].rows.push(r);
      else out.push({ label, rows: [r] });
    });
    return out;
  }, [shownRows]);
  const orders = shownRows.filter((r) => r.type === "order");
  const sales = orders.filter((r) => r.status === "completed").reduce((s, r) => s + total(r), 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kiosk sm:max-w-2xl max-h-[88vh] flex flex-col overflow-hidden" data-testid="order-history-dialog">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Order history</DialogTitle>
          <DialogDescription>Everything from the last 30 days. Orders are deleted automatically after 45 days.</DialogDescription>
        </DialogHeader>
        {rows && rows.length > 0 && (
          <div className="flex flex-wrap items-center gap-2">
            <DayPicker available={available} picked={picked} setPicked={setPicked} />
            <div className="flex rounded-full border border-[var(--line)] p-1" data-testid="history-status-filter">
              {FILTERS.map(([k, l]) => (
                <button key={k} onClick={() => setShow(k)} data-testid={`history-filter-${k}`}
                  className={`h-8 px-3 rounded-full text-sm font-medium transition-colors ${show === k ? (k === "cancelled" ? "bg-red-600 text-white" : "bg-[var(--accent)] text-white") : "opacity-70 hover:opacity-100"}`}>{l}</button>
              ))}
            </div>
          </div>
        )}
        {rows && (
          <div className="grid grid-cols-3 gap-2 text-center" data-testid="order-history-summary">
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-xl font-semibold">{shownRows.length}</div><div className="text-xs opacity-60">Requests</div></div>
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-xl font-semibold">{orders.length}</div><div className="text-xs opacity-60">Food & drink orders</div></div>
            <div className="rounded-lg border border-[var(--line)] p-3"><div className="text-sm sm:text-xl font-semibold tabular-nums whitespace-nowrap leading-7">{money(sales, currency)}</div><div className="text-xs opacity-60">Delivered orders</div></div>
          </div>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain -mx-6 px-6" data-testid="order-history-list">
        {error && <p className="text-sm text-red-600" data-testid="order-history-error">{error}</p>}
        {!rows && !error && <p className="text-sm opacity-60 py-8 text-center">Loading…</p>}
        {rows && !rows.length && <p className="text-sm opacity-60 py-8 text-center" data-testid="order-history-empty">No orders in the last 30 days.</p>}
        {days.map((d) => (
          <section key={d.label} data-testid="order-history-day">
            <h3 className="text-xs font-semibold uppercase tracking-wide opacity-60 mt-2 mb-1">{d.label} · {d.rows.length} {d.rows.length === 1 ? "order" : "orders"}</h3>
            {d.rows.map((r) => <HistoryRow key={r.id} r={r} currency={currency} />)}
          </section>
        ))}
        </div>
      </DialogContent>
    </Dialog>
  );
};
