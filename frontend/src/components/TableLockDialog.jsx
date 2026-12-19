import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Minus, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

export const TableLockDialog = ({ open, onOpenChange, api, tables, onPicked, current }) => {
  const [at, setAt] = useState(0);
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const sorted = [...tables].sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0) || a.number.localeCompare(b.number));

  useEffect(() => {
    if (open) {
      setCode("");
      setUnlocked(false);
      setAt(Math.max(0, sorted.findIndex((t) => t.id === current)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const pick = (t) => {
    onPicked(t.id);
    onOpenChange(false);
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/staff/verify-code", { restaurant_code: code });
      toast.dismiss();
      setUnlocked(true);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="kiosk sm:max-w-md" data-testid="table-lock-dialog">
        <DialogHeader>
          <DialogTitle className="text-2xl">{unlocked ? "Choose the table" : "Staff only"}</DialogTitle>
          <DialogDescription>{unlocked ? "Orders from this menu will go to the table you choose." : "Enter the Restaurant ID to set or change the table."}</DialogDescription>
        </DialogHeader>
        {!unlocked ? (
          <form onSubmit={verify} className="space-y-4">
            <Input type="text" inputMode="numeric" autoComplete="off" data-secret="on" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} placeholder="Restaurant ID"
              className="h-14 text-center font-mono-d text-2xl tracking-[0.4em]" data-testid="table-lock-code-input" />
            <Button type="submit" disabled={busy || !code} className="w-full h-12 rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d] text-white" data-testid="table-lock-submit-button">Unlock</Button>
          </form>
        ) : (
          <div className="space-y-5">
            {sorted.length > 0 && (
              <div className="flex items-center justify-center gap-6 py-2">
                <button type="button" onClick={() => setAt((at - 1 + sorted.length) % sorted.length)} aria-label="Previous table" data-testid="pick-table-minus"
                  className="h-14 w-14 rounded-full border border-[var(--line)] bg-white grid place-items-center active:scale-95 transition-transform"><Minus className="h-5 w-5" /></button>
                <span className="w-24 text-center"><span className="block text-xs text-[var(--muted)]">Table</span><span className="text-5xl font-semibold tabular-nums" data-testid="pick-table-number">{sorted[at]?.number}</span></span>
                <button type="button" onClick={() => setAt((at + 1) % sorted.length)} aria-label="Next table" data-testid="pick-table-plus"
                  className="h-14 w-14 rounded-full border border-[var(--line)] bg-white grid place-items-center active:scale-95 transition-transform"><Plus className="h-5 w-5" /></button>
              </div>
            )}
            {sorted.length > 0 && <Button type="button" onClick={() => pick(sorted[at])} className="w-full h-12 rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d] text-white" data-testid="pick-table-save">Save</Button>}
            {!sorted.length && <p className="text-sm text-[var(--muted)]">No tables yet. Ask your platform provider to add them.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
