import { useState } from "react";
import { toast } from "sonner";
import { LogOut } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { errMsg } from "@/lib/api";

export const LockedSignOut = ({ api, onSignOut, className = "flex items-center gap-1.5 text-xs text-[var(--muted)] hover:text-[var(--accent)]",
  label = "Sign out", Icon = LogOut, testid = "restaurant-logout-button", description = "Enter the Restaurant ID to sign out of this menu." }) => {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/staff/verify-code", { restaurant_code: code });
      toast.dismiss();
      setOpen(false);
      onSignOut();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button onClick={() => { setCode(""); setOpen(true); }} className={className} data-testid={testid}>
        <Icon className="h-3.5 w-3.5" /> {label}
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="kiosk sm:max-w-md" data-testid="signout-lock-dialog">
          <DialogHeader>
            <DialogTitle className="text-2xl">Staff only</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <Input type="text" inputMode="numeric" autoComplete="off" data-secret="on" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} placeholder="Restaurant ID"
              className="h-14 text-center font-mono-d text-2xl tracking-[0.4em]" data-testid="signout-lock-code-input" />
            <Button type="submit" disabled={busy || !code} className="w-full h-12 rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d] text-white" data-testid="signout-lock-submit-button">{label}</Button>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
};
