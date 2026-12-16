import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

export const TableLockDialog = ({ open, onOpenChange, api, tables, onPicked }) => {
  const [code, setCode] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const sorted = [...tables].sort((a, b) => (Number(a.number) || 0) - (Number(b.number) || 0) || a.number.localeCompare(b.number));

  useEffect(() => {
    if (open) {
      setCode("");
      setUnlocked(false);
    }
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
          <div className="grid grid-cols-4 gap-3 max-h-[55vh] overflow-y-auto">
            {sorted.map((t) => (
              <button key={t.id} onClick={() => pick(t)} data-testid={`pick-table-${t.number}`}
                className="h-16 rounded-xl border border-[var(--line)] bg-white text-xl font-semibold active:scale-95 transition-transform hover:border-[var(--accent)]">
                {t.number}
              </button>
            ))}
            {!sorted.length && <p className="col-span-4 text-sm text-[var(--muted)]">No tables yet. Ask your platform provider to add them.</p>}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
