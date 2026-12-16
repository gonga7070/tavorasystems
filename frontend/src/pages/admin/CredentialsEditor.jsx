import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Eye, EyeOff, Shuffle } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { adminApi, errMsg } from "@/lib/api";

const useTaken = (r, code, codeOk) => {
  const [taken, setTaken] = useState(false);
  useEffect(() => {
    setTaken(false);
    if (!codeOk || code === r.code) return;
    const t = setTimeout(() => {
      adminApi.get(`/admin/restaurants/${r.id}/code-available`, { params: { code } })
        .then(({ data }) => setTaken(!data.available)).catch(() => {});
    }, 300);
    return () => clearTimeout(t);
  }, [code, codeOk, r.id, r.code]);
  return taken;
};

export const CredentialsEditor = ({ r, onSaved }) => {
  const [code, setCode] = useState(r.code);
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const codeOk = /^\d{6}$/.test(code);
  const taken = useTaken(r, code, codeOk);
  const pwOk = pw === "" || pw.length >= 10;
  const codeChanged = code !== r.code;
  const changed = codeChanged || pw !== "";
  const randomId = async () => {
    try {
      const { data } = await adminApi.get(`/admin/restaurants/${r.id}/random-code`);
      setCode(data.code);
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  const save = async () => {
    setBusy(true);
    try {
      const body = { ...(codeChanged && { code }), ...(pw && { password: pw }) };
      const { data } = await adminApi.put(`/admin/restaurants/${r.id}/credentials`, body);
      onSaved(data);
      setPw("");
      toast.success("Sign-in details updated");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3" data-testid="credentials-editor">
      <div className="space-y-2">
        <Label htmlFor="cred-code">ID number</Label>
        <div className="flex gap-2">
          <Input id="cred-code" inputMode="numeric" autoComplete="off" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="font-mono-d" data-testid="cred-code-input" />
          <Button type="button" variant="outline" className="rounded-full shrink-0 gap-1.5" onClick={randomId} data-testid="cred-random-id-button">
            <Shuffle className="h-4 w-4" /> Random
          </Button>
        </div>
        {!codeOk && <p className="text-xs text-red-600" data-testid="cred-code-error">ID number must be exactly 6 digits.</p>}
        {codeOk && taken && <p className="text-xs text-red-600" data-testid="cred-code-taken">That ID number is already used by another restaurant.</p>}
      </div>
      <div className="space-y-2">
        <Label htmlFor="cred-pw">New password</Label>
        <div className="relative">
          <Input id="cred-pw" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-secret={show ? "off" : "on"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="Leave empty to keep current" className="pr-11" data-testid="cred-password-input" />
          <button type="button" onClick={() => setShow(!show)} aria-label="Show password" className="absolute right-1 top-1/2 -translate-y-1/2 h-9 w-9 grid place-items-center text-[var(--muted)]" data-testid="cred-password-toggle">
            {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <p className={`text-xs ${pwOk ? "text-[var(--muted)]" : "text-red-600"}`} data-testid="cred-password-hint">At least 10 characters{pw ? ` (${pw.length}/10)` : ""}.</p>
      </div>
      <Button className="w-full rounded-full" disabled={!changed || !codeOk || taken || !pwOk || busy} onClick={() => setConfirm(true)} data-testid="cred-save-button">
        {busy ? "Saving…" : "Save sign-in details"}
      </Button>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} onConfirm={save} confirmLabel="Save changes" testid="cred-confirm"
        title="Save new sign-in details?"
        description={<ul className="list-disc pl-5 space-y-1">
          {codeChanged && <li>ID number changes from <b>{r.code}</b> to <b>{code}</b>. Staff must use the new ID to sign in.</li>}
          {pw && <li>Password changes for new sign-ins. Menus and dashboards that are already open stay signed in.</li>}
        </ul>} />
    </div>
  );
};
