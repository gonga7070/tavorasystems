import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoginShell } from "@/components/LoginShell";
import { publicApi, setToken, errMsg } from "@/lib/api";

export default function AdminLogin() {
  const nav = useNavigate();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await publicApi.post("/auth/admin/login", { password });
      setToken("admin", data.token);
      nav("/admin");
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginShell eyebrow="Owner console" title="Welcome back" subtitle="Sign in to manage every restaurant on your platform.">
      <form onSubmit={submit} autoComplete="off" className="space-y-5" data-testid="admin-login-form">
        <div className="space-y-2">
          <Label htmlFor="pw">Password</Label>
          <div className="relative">
            <Input id="pw" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-secret={show ? "off" : "on"} required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 bg-white pr-12" data-testid="admin-login-password-input" />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} className="absolute right-0 top-0 h-12 w-12 grid place-items-center text-[var(--muted)] hover:text-[var(--ink)]" data-testid="admin-login-password-toggle">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>
        <Button type="submit" disabled={busy} className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-black" data-testid="admin-login-submit-button">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </LoginShell>
  );
}
