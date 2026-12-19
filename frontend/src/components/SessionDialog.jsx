import { useEffect, useState } from "react";
import { Minus, Pencil, Plus, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const MODES = [["person", "Order by person"], ["together", "Order all together"]];

const ModePick = ({ mode, setMode }) => (
  <div className="grid grid-cols-2 gap-2" data-testid="session-mode">
    {MODES.map(([k, l]) => (
      <button key={k} type="button" onClick={() => setMode(k)} aria-pressed={mode === k} data-testid={`session-mode-${k}`}
        className={`h-12 rounded-2xl text-sm font-semibold transition-colors ${mode === k ? "glass-tint" : "glass opacity-70"}`}>{l}</button>
    ))}
  </div>
);

export const SessionDialog = ({ open, session: live, tableNumber, busy, brand, onStart, onSave, onClose, allowRemove = false, onEditOrders = null, tables = [], tableId = "" }) => {
  const [tableAt, setTableAt] = useState(0);
  const [session, setSession] = useState(live);
  const [count, setCount] = useState(2);
  const [mode, setMode] = useState("person");
  const [people, setPeople] = useState([]);
  const [ask, setAsk] = useState(null);
  useEffect(() => {
    if (!open) return;
    setSession(live);
    setMode(live?.mode || "person");
    setPeople(live?.people || []);
    setCount(2);
    setTableAt(Math.max(0, tables.findIndex((t) => t.id === tableId)));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, live]);
  const rename = (idx, name) => setPeople(people.map((p, i) => (i === idx ? { ...p, name: name.slice(0, 40) } : p)));
  const valid = people.every((p) => p.name.trim());

  return (
    <Dialog open={open} onOpenChange={(o) => !o && session && onClose()}>
      <DialogContent className="kiosk sm:max-w-md rounded-3xl p-7 max-h-[90vh] overflow-y-auto" style={{ "--tint": brand }} data-testid="session-dialog"
        onInteractOutside={(e) => !session && e.preventDefault()} onEscapeKeyDown={(e) => !session && e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="text-3xl font-semibold">{session ? "People at this table" : `Table ${tables[tableAt]?.number ?? tableNumber}`}</DialogTitle>
          <DialogDescription>{session ? "Rename people, add someone, or change how the table orders." : "How many people are at the table, and how will they order?"}</DialogDescription>
        </DialogHeader>
        {!session && tables.length > 1 && (
          <div className="flex items-center justify-center gap-6 py-2" data-testid="session-table">
            <button type="button" onClick={() => setTableAt((tableAt - 1 + tables.length) % tables.length)} className="h-14 w-14 rounded-full glass grid place-items-center" aria-label="Previous table" data-testid="session-table-minus"><Minus className="h-5 w-5" /></button>
            <span className="w-24 text-center"><span className="block text-xs opacity-60">Table</span><span className="text-5xl font-semibold tabular-nums" data-testid="session-table-number">{tables[tableAt]?.number}</span></span>
            <button type="button" onClick={() => setTableAt((tableAt + 1) % tables.length)} className="h-14 w-14 rounded-full glass grid place-items-center" aria-label="Next table" data-testid="session-table-plus"><Plus className="h-5 w-5" /></button>
          </div>
        )}
        {!session && (
          <div className="flex items-center justify-center gap-6 py-2">
            <button type="button" onClick={() => setCount(Math.max(1, count - 1))} className="h-14 w-14 rounded-full glass grid place-items-center" aria-label="Fewer people" data-testid="session-count-minus"><Minus className="h-5 w-5" /></button>
            <span className="w-24 text-center"><span className="block text-xs opacity-60">People</span><span className="text-5xl font-semibold tabular-nums" data-testid="session-count">{count}</span></span>
            <button type="button" onClick={() => setCount(Math.min(30, count + 1))} className="h-14 w-14 rounded-full glass grid place-items-center" aria-label="More people" data-testid="session-count-plus"><Plus className="h-5 w-5" /></button>
          </div>
        )}
        {session && (
          <div className="space-y-2" data-testid="session-people">
            {people.map((p, i) => (
              <div key={p.id || `new-${i}`} className="flex gap-2">
                <input value={p.name} onChange={(e) => rename(i, e.target.value)} autoComplete="off" data-testid={`session-person-${i}`}
                  className="flex-1 min-w-0 h-12 rounded-xl glass px-4 outline-none focus:ring-2 focus:ring-[color:var(--tint)]/40" />
                {(!p.id || (allowRemove && people.length > 1)) && (
                  <button type="button" onClick={() => setAsk(i)} aria-label="Remove" className="h-12 w-12 rounded-xl glass grid place-items-center" data-testid={`session-person-remove-${i}`}><X className="h-4 w-4" /></button>
                )}
              </div>
            ))}
            <button type="button" onClick={() => setPeople([...people, { id: "", name: `Person ${people.length + 1}` }])} disabled={people.length >= 30} data-testid="session-add-person"
              className="w-full h-12 rounded-xl glass text-sm font-semibold flex items-center justify-center gap-2 disabled:opacity-50"><Plus className="h-4 w-4" /> Add person</button>
          </div>
        )}
        {session && onEditOrders && (
          <button type="button" onClick={onEditOrders} data-testid="session-edit-orders"
            className="w-full h-12 rounded-xl glass text-sm font-semibold flex items-center justify-center gap-2"><Pencil className="h-4 w-4" /> Edit order</button>
        )}
        <ModePick mode={mode} setMode={setMode} />
        <div className={`grid gap-3 mt-2 ${session ? "grid-cols-[1fr_2fr]" : ""}`}>
          {session && <button type="button" onClick={onClose} className="h-14 rounded-2xl glass font-semibold" data-testid="session-cancel">Back</button>}
          <button type="button" disabled={busy || (session && !valid)} data-testid="session-submit"
            onClick={() => (session ? onSave({ mode, people: people.map((p) => ({ id: p.id, name: p.name.trim() })) }) : onStart({ mode, people_count: count, table_id: tables[tableAt]?.id || tableId }))}
            className="h-14 rounded-2xl glass-tint text-lg font-semibold disabled:opacity-50">Save</button>
        </div>
      </DialogContent>
      <ConfirmDialog open={ask !== null} onOpenChange={(o) => !o && setAsk(null)} onConfirm={() => setPeople(people.filter((_, x) => x !== ask))} testid="session-remove-confirm"
        title={`Remove ${people[ask]?.name || "this person"}?`} confirmLabel="Remove" description="Their orders stay in the session under Whole table." />
    </Dialog>
  );
};
