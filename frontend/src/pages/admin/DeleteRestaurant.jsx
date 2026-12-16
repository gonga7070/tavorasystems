import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { adminApi, errMsg } from "@/lib/api";

export const DeleteRestaurant = ({ r }) => {
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminApi.post(`/admin/restaurants/${r.id}/delete`, { restaurant_code: code });
      toast.success(`${r.name} deleted`);
      nav("/admin");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2 border-t border-[var(--line)] pt-6">
      <Button variant="outline" className="w-full rounded-full text-red-700 border-red-200 hover:bg-red-50" onClick={() => { setCode(""); setOpen(true); }} data-testid="delete-restaurant-button">
        Delete restaurant
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="text-2xl">Delete {r.name}?</DialogTitle>
            <DialogDescription>This permanently removes its menu, tables, waiters and requests. Type the Restaurant ID to confirm.</DialogDescription>
          </DialogHeader>
          <form onSubmit={remove} className="space-y-4" data-testid="delete-restaurant-form">
            <Input value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} inputMode="numeric" autoComplete="off" placeholder="Restaurant ID" className="h-12 font-mono-d text-lg tracking-widest" data-testid="delete-restaurant-code-input" />
            <Button type="submit" disabled={busy || !code} className="w-full h-11 rounded-full bg-red-700 hover:bg-red-800" data-testid="delete-restaurant-confirm-button">
              {busy ? "Deleting…" : "Delete permanently"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};
