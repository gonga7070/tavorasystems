import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { clock } from "@/lib/api";

export const SessionOrdersDialog = ({ session, busy, brand, onSave, onClose }) => {
  const [picked, setPicked] = useState({});
  useEffect(() => {
    if (session) setPicked(Object.fromEntries(session.orders.map((o) => [o.id, (o.people || []).map((p) => p.id)])));
  }, [session]);
  if (!session) return null;
  const here = new Set(session.people.map((p) => p.id));
  const toggle = (oid, pid) => setPicked({ ...picked, [oid]: picked[oid].includes(pid) ? picked[oid].filter((x) => x !== pid) : [...picked[oid], pid] });
  const changed = session.orders.filter((o) => {
    const was = (o.people || []).map((p) => p.id).filter((id) => here.has(id)).sort().join();
    return was !== [...(picked[o.id] || [])].filter((id) => here.has(id)).sort().join();
  });

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="kiosk sm:max-w-lg rounded-3xl p-7 max-h-[90vh] overflow-y-auto" style={{ "--tint": brand }} data-testid="session-orders-dialog">
        <DialogHeader>
          <DialogTitle className="text-3xl font-semibold">Edit orders</DialogTitle>
          <DialogDescription>Table {session.table_number}. Tap names to choose who each order belongs to. No name means the whole table.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {session.orders.map((o) => (
            <div key={o.id} className="glass rounded-2xl p-4" data-testid={`session-order-edit-${o.id}`}>
              <div className="text-xs opacity-60">{clock(o.created_at)}</div>
              <div className="font-semibold">{o.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</div>
              <div className="flex flex-wrap gap-2 mt-3">
                {session.people.map((p) => {
                  const on = (picked[o.id] || []).includes(p.id);
                  return (
                    <button key={p.id} type="button" onClick={() => toggle(o.id, p.id)} aria-pressed={on} data-testid={`session-order-${o.id}-person-${p.id}`}
                      className={`h-10 px-4 rounded-full text-sm font-semibold transition-colors ${on ? "glass-tint" : "glass opacity-70"}`}>{p.name}</button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-[1fr_2fr] gap-3 mt-2">
          <button type="button" onClick={onClose} className="h-14 rounded-2xl glass font-semibold" data-testid="session-orders-cancel">Back</button>
          <button type="button" disabled={busy || !changed.length} data-testid="session-orders-save"
            onClick={() => onSave(changed.map((o) => ({ id: o.id, person_ids: picked[o.id].filter((id) => here.has(id)) })))}
            className="h-14 rounded-2xl glass-tint text-lg font-semibold disabled:opacity-50">Save</button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
