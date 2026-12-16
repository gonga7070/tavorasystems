import { useState } from "react";
import { Clock, X } from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { clock, price } from "@/lib/api";

const Lines = ({ req, currency }) => (req.items?.length
  ? req.items.map((i) => (
    <div key={i.item_id} className="flex gap-2 text-sm">
      <span className="w-7 shrink-0 tabular-nums">{i.quantity}×</span>
      <span className="flex-1 min-w-0">{i.name}</span>
      <span className="tabular-nums text-[var(--muted)]">{price(i.price * i.quantity, currency)}</span>
    </div>
  ))
  : <div className="text-sm">{req.title}</div>);

export const TableWaiting = ({ reqs, currency, onCancel }) => {
  const [ask, setAsk] = useState(null);
  if (!reqs.length) return null;
  return (
    <div className="rounded-3xl glass-panel p-5 mt-4 rise-in" data-testid="table-waiting">
      <div className="font-semibold text-lg">Waiting</div>
      <p className="text-xs text-[var(--muted)] mb-3">Sent to the desk. These stay here until staff mark them delivered.</p>
      <div className="space-y-3">
        {reqs.map((r) => (
          <div key={r.id} className="rounded-2xl border border-[var(--line)] p-3" data-testid={`table-waiting-${r.id}`}>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs text-[var(--muted)] tabular-nums">{clock(r.created_at)}</span>
              <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800" data-testid={`table-waiting-status-${r.id}`}>
                <Clock className="h-3 w-3" /> Waiting
              </span>
            </div>
            <Lines req={r} currency={currency} />
            {r.note && <div className="text-xs text-[var(--muted)] mt-1">Note: {r.note}</div>}
            {r.cancel_requested
              ? <div className="text-xs font-semibold text-red-600 mt-2" data-testid={`table-cancel-requested-${r.id}`}>Cancel requested. Waiting for staff to approve.</div>
              : (
                <button onClick={() => (r.type === "order" ? setAsk(r) : onCancel(r))} data-testid={`table-cancel-${r.id}`}
                  className="mt-2 h-9 px-3 rounded-full border border-[var(--line)] text-xs font-semibold flex items-center gap-1 hover:text-red-600 hover:border-red-600 transition-colors">
                  <X className="h-3 w-3" /> {r.type === "order" ? "Request to cancel" : "Cancel"}
                </button>
              )}
          </div>
        ))}
      </div>
      <ConfirmDialog open={!!ask} onOpenChange={(o) => !o && setAsk(null)} onConfirm={() => onCancel(ask)} testid="table-cancel-confirm"
        title="Ask to cancel this order?" confirmLabel="Yes, request cancel" cancelLabel="Keep order" description={ask ? `${ask.title}. Staff must approve before it is cancelled.` : ""} />
    </div>
  );
};
