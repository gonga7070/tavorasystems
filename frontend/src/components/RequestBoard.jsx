import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Volume2, VolumeX, Wifi, WifiOff } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { errMsg } from "@/lib/api";
import { useRealtime, useInterval } from "@/lib/realtime";
import { chime, unlockAudio, audioReady } from "@/lib/sound";
import { CATEGORIES } from "@/lib/requestMeta";
import { RequestCard } from "./RequestCard";

const SCOPES = [["open", "Waiting"], ["in_progress", "Pending"], ["completed", "Delivered"], ["cancelled", "Cancelled"]];

const Filters = ({ tables, table, setTable, category, setCategory, waiters, waiter, setWaiter, dark }) => {
  const cls = dark ? "bg-white/5 border-white/10 text-white" : "bg-white";
  return (
    <div className="flex flex-wrap gap-2">
      {waiters.length > 0 && (
        <Select value={waiter} onValueChange={setWaiter}>
          <SelectTrigger className={`w-40 ${cls}`} data-testid="filter-waiter-select"><SelectValue /></SelectTrigger>
          <SelectContent><SelectItem value="all">All waiters</SelectItem>{waiters.map((w) => <SelectItem key={w.id} value={w.id} data-testid={`filter-waiter-${w.id}`}>{w.name}</SelectItem>)}</SelectContent>
        </Select>
      )}
      <Select value={table} onValueChange={setTable}>
        <SelectTrigger className={`w-36 ${cls}`} data-testid="filter-table-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All tables</SelectItem>{tables.map((t) => <SelectItem key={t.id} value={t.id}>Table {t.number}</SelectItem>)}</SelectContent>
      </Select>
      <Select value={category} onValueChange={setCategory}>
        <SelectTrigger className={`w-40 ${cls}`} data-testid="filter-category-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="all">All categories</SelectItem>{Object.entries(CATEGORIES).map(([k, v]) => <SelectItem key={k} value={k}>{v.label}</SelectItem>)}</SelectContent>
      </Select>
    </div>
  );
};

export const RequestBoard = ({ api, kind, tables, dark = false, currency, waiters = [], waiterByTable = {}, onAuthLost, onMenuUpdated }) => {
  const [scope, setScope] = useState("open");
  const [table, setTable] = useState("all");
  const [category, setCategory] = useState("all");
  const [waiterId, setWaiterId] = useState("all");
  const withTables = waiters.filter((w) => w.table_ids.length);
  const waiter = withTables.find((w) => w.id === waiterId);
  const [reqs, setReqs] = useState([]);
  const [sound, setSound] = useState(audioReady());
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    const params = { scope };
    if (table !== "all") params.table_id = table;
    if (category !== "all") params.category = category;
    try {
      const { data } = await api.get("/staff/requests", { params });
      setReqs(data);
    } catch (e) {
      if ([401, 403].includes(e?.response?.status)) onAuthLost?.();
    }
  }, [api, scope, table, category, onAuthLost]);

  useEffect(() => {
    load();
  }, [load]);
  useInterval(() => { load(); tick((n) => n + 1); }, 20000);

  const connected = useRealtime(kind, useCallback((m) => {
    if (m.type === "menu.updated" || m.type === "waiters.updated" || m.type === "tables.presence") {
      onMenuUpdated?.();
      return;
    }
    if (m.type === "request.created") {
      const bill = m.request.type === "bill";
      if (sound) chime(bill);
      const who = m.request.waiter_name ? ` (${m.request.waiter_name})` : "";
      toast(bill ? `Table ${m.request.table_number}${who} wants the bill` : `Table ${m.request.table_number}${who}: ${m.request.title}`);
    }
    load();
  }, [load, sound, onMenuUpdated]), true, onAuthLost);

  const setStatus = async (req, status) => {
    try {
      await api.patch(`/staff/requests/${req.id}`, { status });
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const keep = async (req) => {
    try {
      await api.post(`/staff/requests/${req.id}/keep`);
      load();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };

  const enableSound = () => {
    unlockAudio();
    setSound(true);
    chime();
  };

  const tabCls = (on) => on ? (dark ? "bg-[#3a3a40] text-white font-semibold ring-1 ring-white/10" : "bg-white text-[#18181b] font-semibold ring-1 ring-black/10") : (dark ? "text-stone-400 hover:text-white" : "text-[var(--muted)] hover:text-[#18181b]");
  const shown = waiter ? reqs.filter((r) => waiter.table_ids.includes(r.table_id) || r.waiter_name === waiter.name) : reqs;

  return (
    <div className="space-y-5" data-testid="request-board">
      <div className="flex flex-wrap items-center gap-3">
        <div className={`flex rounded-full p-1 border ${dark ? "border-white/10 bg-black/30" : "border-[var(--line)] bg-[#ececee]"}`}>
          {SCOPES.map(([k, l]) => <button key={k} onClick={() => setScope(k)} data-testid={`scope-${k}`} className={`px-4 h-9 rounded-full text-sm font-medium transition-colors ${tabCls(scope === k)}`}>{l}{["open", "in_progress"].includes(k) && scope === k ? ` (${shown.length})` : ""}</button>)}
        </div>
        <Filters tables={tables} table={table} setTable={setTable} category={category} setCategory={setCategory}
          waiters={withTables} waiter={waiter ? waiter.id : "all"} setWaiter={setWaiterId} dark={dark} />
        <div className="flex-1" />
        <span className={`flex items-center gap-1.5 text-xs ${connected ? "text-emerald-500" : "text-amber-500"}`} data-testid="realtime-status">
          {connected ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}{connected ? "Live" : "Reconnecting"}
        </span>
        <button onClick={sound ? () => setSound(false) : enableSound} data-testid="sound-toggle-button"
          className={`flex items-center gap-2 h-10 px-4 rounded-full text-sm font-semibold border transition-transform active:scale-95 ${dark ? "bg-[#2a2a2e] text-white border-white/15" : "bg-white text-[#18181b] border-[var(--line)]"}`}>
          {sound ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}{sound ? "Sound on" : "Tap to enable sound"}
        </button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 items-start" data-testid={`list-${scope}`}>
        {shown.map((r) => <RequestCard key={r.id} req={r} waiter={r.waiter_name || waiterByTable[r.table_id]} onStatus={setStatus} onKeep={keep} dark={dark} currency={currency} />)}
        {!shown.length && <div className="text-sm opacity-60 py-10" data-testid="request-board-empty">{waiter ? `Nothing here for ${waiter.name}.` : scope === "open" ? "Nothing waiting. All delivered." : scope === "in_progress" ? "No pending orders." : "Nothing here yet."}</div>}
      </div>
    </div>
  );
};
