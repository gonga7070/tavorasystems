import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { LoginShell } from "@/components/LoginShell";
import { publicApi, setToken, errMsg } from "@/lib/api";

export default function RestaurantLogin() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const next = params.get("next") === "/desk" ? "/desk" : "/restaurant";
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await publicApi.post("/auth/restaurant/login", { restaurant_code: code, password });
      setToken(next === "/desk" ? "desk" : "restaurant", data.token);
      nav(next);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginShell eyebrow={next === "/desk" ? "Dashboard" : "Restaurant Menu"} title="Sign in" subtitle="Use the Restaurant ID and password from your platform provider.">
      <form onSubmit={submit} autoComplete="off" className="space-y-5" data-testid="restaurant-login-form">
        <div className="space-y-2">
          <Label htmlFor="rid">Restaurant ID</Label>
          <Input id="rid" inputMode="numeric" autoComplete="off" required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="h-12 bg-white font-mono-d text-lg tracking-widest" data-testid="restaurant-login-id-input" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="rpw">Password</Label>
          <Input id="rpw" type="text" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false} data-secret="on" required value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 bg-white" data-testid="restaurant-login-password-input" />
        </div>
        <Button type="submit" disabled={busy} className="w-full h-12 rounded-full bg-[var(--ink)] hover:bg-black" data-testid="restaurant-login-submit-button">
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </LoginShell>
  );
}
