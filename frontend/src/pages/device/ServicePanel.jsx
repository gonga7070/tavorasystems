import { useState } from "react";
import { Receipt, Send } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { money, price } from "@/lib/api";
import { CATEGORIES } from "@/lib/requestMeta";
import { Stepper } from "./MenuGrid";

const TILES = ["water", "napkins", "cutlery", "condiments", "waiter", "custom"];

const OrderReceipt = ({ open, onClose, lines, total, note, currency, brand, busy, onRequest, people, who, setWho }) => (
  <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
    <DialogContent className="kiosk sm:max-w-md rounded-3xl p-7" data-testid="order-receipt-dialog">
      <DialogHeader>
        <DialogTitle className="text-3xl font-semibold" data-testid="order-receipt-title">Request</DialogTitle>
        <DialogDescription>Check your order, then tap Request to send it.</DialogDescription>
      </DialogHeader>
      <div className="font-mono-d text-sm border-y border-dashed border-[var(--line)] py-4 space-y-2" data-testid="order-receipt-lines">
        {lines.map(({ item, q }) => (
          <div key={item.id} className="flex gap-3" data-testid={`receipt-line-${item.id}`}>
            <span className="w-8 shrink-0">{q}×</span>
            <span className="flex-1 min-w-0">{item.name}</span>
            <span className="tabular-nums">{price(item.price * q, currency)}</span>
          </div>
        ))}
        {note.trim() && <div className="pt-2 text-[var(--muted)] font-sans" data-testid="order-receipt-note">Note: {note}</div>}
      </div>
      <div className="flex justify-between items-baseline">
        <span className="font-semibold">Total</span>
        <span className="text-2xl font-semibold tabular-nums" data-testid="order-receipt-total">{money(total, currency)}</span>
      </div>
      {people && (
        <div data-testid="order-who">
          <div className="font-semibold mb-2">Who is ordering?</div>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => {
              const on = who.includes(p.id);
              return (
                <button key={p.id} type="button" onClick={() => setWho(on ? who.filter((x) => x !== p.id) : [...who, p.id])} aria-pressed={on} style={{ "--tint": brand }}
                  data-testid={`order-who-${p.id}`} className={`h-11 px-4 rounded-full text-sm font-semibold transition-colors ${on ? "glass-tint" : "glass opacity-70"}`}>{p.name}</button>
              );
            })}
          </div>
        </div>
      )}
      <div className="grid grid-cols-[1fr_2fr] gap-3 mt-2">
        <button onClick={onClose} className="h-14 rounded-2xl glass font-semibold" data-testid="order-receipt-back-button">Back</button>
        <button onClick={onRequest} disabled={busy || (people && !who.length)} style={{ "--tint": brand }} data-testid="order-receipt-request-button"
          className="h-14 rounded-2xl glass-tint text-lg font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
          <Send className="h-5 w-5" /> {busy ? "Sending…" : "Request"}
        </button>
      </div>
    </DialogContent>
  </Dialog>
);

export const Cart = ({ menu, currency, cart, setCart, onSendOrder, busy, brand, people }) => {
  const [note, setNote] = useState("");
  const [who, setWho] = useState([]);
  const [review, setReview] = useState(false);
  const lines = Object.entries(cart).filter(([, q]) => q > 0).map(([id, q]) => ({ item: menu.items.find((i) => i.id === id), q })).filter((l) => l.item && !l.item.sold_out);
  const total = lines.reduce((s, l) => s + l.item.price * l.q, 0);
  if (!lines.length) return (
    <div className="rounded-3xl glass-panel p-5" data-testid="customer-cart">
      <div className="font-serif-d text-2xl">Table Order</div>
      <p className="text-[var(--muted)] mt-2">Tap + on any dish or drink to add it here.</p>
    </div>
  );
  return (
    <div className="rounded-3xl glass-panel p-5 rise-in" data-testid="customer-cart">
      <div className="font-serif-d text-2xl">Table Order</div>
      <div className="mt-4 space-y-3">
        {lines.map(({ item, q }) => (
          <div key={item.id} className="flex items-center gap-3 rise-in">
            <div className="flex-1 min-w-0"><div className="font-semibold truncate">{item.name}</div><div className="text-xs text-[var(--muted)]">{price(item.price * q, currency)}</div></div>
            <Stepper qty={q} onChange={(n) => setCart({ ...cart, [item.id]: Math.max(0, n) })} id={`cart-${item.id}`} />
          </div>
        ))}
      </div>
      <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 300))} placeholder="Add a note (allergies, no ice…)"
        className="mt-4 w-full h-12 rounded-xl glass px-4 outline-none focus:ring-2 focus:ring-[color:var(--tint)]/40" data-testid="cart-note-input" />
      <div className="flex justify-between mt-4 text-sm text-[var(--muted)]"><span>Items</span><span className="font-semibold text-[var(--ink)]" data-testid="cart-total">{lines.reduce((s, l) => s + l.q, 0)} · {money(total, currency)}</span></div>
      <button onClick={() => { setWho([]); setReview(true); }} disabled={busy} data-testid="send-order-button" style={{ "--tint": brand }}
        className="mt-4 w-full h-16 rounded-2xl glass-tint text-lg font-semibold flex items-center justify-center gap-2 disabled:opacity-50">
        <Send className="h-5 w-5" /> Request
      </button>
      <OrderReceipt open={review} onClose={() => setReview(false)} lines={lines} total={total} note={note} currency={currency} brand={brand} busy={busy} people={people} who={who} setWho={setWho}
        onRequest={async () => { if (await onSendOrder(note, who)) { setNote(""); setReview(false); } }} />
    </div>
  );
};

export const ServicePanel = ({ onService, ...cartProps }) => (
  <aside className="p-6 md:pl-0 space-y-5 md:sticky md:top-[81px] md:h-[calc(100vh-81px)] md:overflow-y-auto no-scrollbar">
    <Cart {...cartProps} />
    <div className="rounded-3xl bg-white border border-[var(--line)] p-5">
      <div className="font-serif-d text-2xl">Need something?</div>
      <div className="grid grid-cols-2 gap-3 mt-4">
        {TILES.map((t) => {
          const M = CATEGORIES[t];
          return (
            <button key={t} onClick={() => onService(t)} data-testid={`service-${t}-button`}
              className="h-24 rounded-2xl bg-[var(--paper)] flex flex-col items-center justify-center gap-2 font-semibold active:scale-95 transition-transform hover:bg-[var(--line)]">
              <M.icon className="h-6 w-6" strokeWidth={1.7} />{t === "waiter" ? "Call waiter" : M.label}
            </button>
          );
        })}
      </div>
      <button onClick={() => onService("bill")} data-testid="service-bill-button"
        className="mt-3 w-full h-20 rounded-2xl bg-[var(--ink)] text-white text-lg font-semibold flex items-center justify-center gap-3 active:scale-[0.98] transition-transform">
        <Receipt className="h-6 w-6" /> Request the bill
      </button>
    </div>
  </aside>
);
