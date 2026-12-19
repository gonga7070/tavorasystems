import { CheckCheck, Hourglass, X } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { clock, minutesAgo, money, price } from "@/lib/api";
import { CATEGORIES, STATUS } from "@/lib/requestMeta";

const Dash = () => <div className="border-t border-dashed border-current opacity-20 my-3" />;

const Lines = ({ req, currency }) => {
  if (req.items?.length) {
    return req.items.map((i) => (
      <div key={i.item_id} className="flex gap-2 text-sm">
        <span className="w-8 shrink-0 font-semibold font-mono-d">{i.quantity}×</span>
        <span className="flex-1">{i.name}</span>
        <span className="tabular-nums font-mono-d">{price(i.price * i.quantity, currency)}</span>
      </div>
    ));
  }
  return <div className="text-base font-semibold">{req.title}</div>;
};

const CancelButton = ({ req, onConfirm }) => (
  <AlertDialog>
    <AlertDialogTrigger asChild>
      <button data-testid={`cancel-${req.id}`} aria-label="Cancel request"
        className="h-12 w-11 shrink-0 rounded-md border border-current grid place-items-center opacity-50 hover:opacity-100 transition-opacity">
        <X className="h-4 w-4" />
      </button>
    </AlertDialogTrigger>
    <AlertDialogContent data-testid={`cancel-confirm-dialog-${req.id}`}>
      <AlertDialogHeader>
        <AlertDialogTitle>Cancel this request?</AlertDialogTitle>
        <AlertDialogDescription>Table {req.table_number} · {req.title}. It will move to Cancelled.</AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel data-testid={`cancel-keep-${req.id}`}>Keep it</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm} className="bg-red-600 hover:bg-red-700 text-white" data-testid={`cancel-confirm-${req.id}`}>Yes, cancel</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);

export const RequestCard = ({ req, waiter, onStatus, onKeep, dark, currency }) => {
  const meta = CATEGORIES[req.category] || CATEGORIES.custom;
  const st = STATUS[req.status];
  const bill = req.type === "bill";
  const open = ["pending", "accepted", "in_progress"].includes(req.status);
  const total = req.items?.reduce((s, i) => s + i.price * i.quantity, 0);
  const paper = bill ? "bg-amber-100 text-[#18181b] border-amber-400" : dark ? "bg-[#1c1d19] text-stone-100 border-white/15" : "bg-white text-[#18181b] border-[#d4d4d8]";
  return (
    <div data-testid={`request-card-${req.id}`} className={`border rounded-lg p-4 shadow-sm hover:shadow-md transition-shadow ${paper}`}>
      <div className="flex items-center justify-between">
        <span className="text-xl font-bold min-w-0 truncate" data-testid={`request-table-${req.id}`}>Table {req.table_number}{waiter && <span className="font-semibold opacity-60" data-testid={`request-waiter-${req.id}`}> · {waiter}</span>}</span>
        <span className="text-sm tabular-nums font-mono-d" data-testid={`request-time-${req.id}`}>{clock(req.created_at)}</span>
      </div>
      <div className="flex justify-between text-xs opacity-60 mt-2">
        <span>{bill ? "Bill request" : meta.label}{req.source === "staff" && " · staff"}</span>
        <span>{minutesAgo(req.created_at)}</span>
      </div>
      {req.people?.length > 0 && <div className="text-sm font-semibold mt-2" data-testid={`request-people-${req.id}`}>For {req.people.map((p) => p.name).join(", ")}</div>}
      <Dash />
      <div className="space-y-1" data-testid={`request-title-${req.id}`}><Lines req={req} currency={currency} /></div>
      {req.items?.length > 0 && req.details && <div className="text-sm mt-1">{req.details}</div>}
      {req.note && <div className="text-sm mt-2 px-2 py-1 rounded bg-black/5">Note: {req.note}</div>}
      {total > 0 && (
        <>
          <Dash />
          <div className="flex justify-between text-sm font-semibold"><span>Total</span><span className="tabular-nums font-mono-d">{money(total, currency)}</span></div>
        </>
      )}
      <Dash />
      <div className="flex items-center justify-between text-xs">
        <span className="opacity-50 font-mono-d">#{req.id.slice(0, 6).toUpperCase()}</span>
        <span className={`px-2 py-0.5 border rounded-full font-semibold ${st.chip}`} data-testid={`request-status-${req.id}`}>{st.label}</span>
      </div>
      {open && req.cancel_requested && <div className="mt-3 text-sm font-semibold text-red-600" data-testid={`cancel-requested-${req.id}`}>Table asked to cancel this order</div>}
      {open && req.cancel_requested && (
        <div className="flex gap-2 mt-3">
          <button onClick={() => onKeep(req)} data-testid={`cancel-decline-${req.id}`}
            className="flex-1 min-w-0 h-12 px-2 rounded-md border border-current opacity-70 hover:opacity-100 font-semibold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.98]">
            Keep order
          </button>
          <button onClick={() => onStatus(req, "cancelled")} data-testid={`cancel-approve-${req.id}`}
            className="flex-1 min-w-0 h-12 px-2 rounded-md border border-red-600 bg-red-600 hover:bg-red-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.98]">
            Approve cancel
          </button>
        </div>
      )}
      {open && !req.cancel_requested && (
        <div className="flex gap-2 mt-3">
          <button onClick={() => onStatus(req, req.status === "in_progress" ? "pending" : "in_progress")} aria-pressed={req.status === "in_progress"} data-testid={`pending-${req.id}`}
            className={`flex-1 min-w-0 h-12 px-2 rounded-md border font-semibold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.98] ${req.status === "in_progress"
              ? "bg-emerald-600 border-emerald-600 text-white" : "border-current opacity-70 hover:opacity-100"}`}>
            <Hourglass className="h-4 w-4 shrink-0" /> Pending
          </button>
          <button onClick={() => onStatus(req, "completed")} data-testid={`complete-${req.id}`}
            className="flex-1 min-w-0 h-12 px-2 rounded-md border border-emerald-600 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors active:scale-[0.98]">
            <CheckCheck className="h-4 w-4 shrink-0" /> Delivered
          </button>
          <CancelButton req={req} onConfirm={() => onStatus(req, "cancelled")} />
        </div>
      )}
    </div>
  );
};
