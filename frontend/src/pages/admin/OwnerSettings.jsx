import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { toast } from "sonner";
import { Sun, Moon, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { adminApi, errMsg } from "@/lib/api";

const Card = ({ title, desc, children }) => (
  <div className="rounded-2xl border border-[var(--line)] bg-white p-6 space-y-5">
    <div>
      <h3 className="font-semibold text-xl">{title}</h3>
      {desc && <p className="text-sm text-[var(--muted)] mt-1">{desc}</p>}
    </div>
    {children}
  </div>
);

const Appearance = ({ theme, setTheme }) => (
  <Card title="Appearance" desc="Only changes how the owner console looks for you.">
    <div className="grid grid-cols-2 gap-3 max-w-md">
      {[["light", "Light mode", Sun], ["dark", "Dark mode", Moon]].map(([k, l, Icon]) => (
        <button key={k} onClick={() => setTheme(k)} data-testid={`owner-theme-${k}`}
          className={`h-20 rounded-xl border-2 flex flex-col items-center justify-center gap-1.5 font-semibold transition-colors ${theme === k ? "border-[var(--accent)]" : "border-[var(--line)]"}`}>
          <Icon className="h-5 w-5" /> {l}
        </button>
      ))}
    </div>
  </Card>
);

const Profile = ({ admin, setAdmin }) => {
  const [name, setName] = useState(admin.name || "");
  const save = async (e) => {
    e.preventDefault();
    try {
      const { data } = await adminApi.put("/admin/me", { name });
      setAdmin(data);
      toast.success("Name saved");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <Card title="Your profile">
      <form onSubmit={save} className="space-y-4 max-w-md" data-testid="owner-profile-form">
        <div className="space-y-2"><Label>Display name</Label><Input value={name} onChange={(e) => setName(e.target.value)} required data-testid="owner-name-input" /></div>
        <Button type="submit" className="rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d] text-white" data-testid="owner-name-save-button">Save</Button>
      </form>
    </Card>
  );
};

const SignIn = () => {
  const [saved, setSaved] = useState(null);
  const [form, setForm] = useState({ password: "" });
  const [show, setShow] = useState(false);
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    adminApi.get("/admin/credentials").then(({ data }) => {
      const d = { password: data.password || "" };
      setSaved(d);
      setForm(d);
    }).catch((err) => toast.error(errMsg(err)));
  }, []);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const dirty = saved && form.password !== saved.password;
  const save = async () => {
    try {
      const { data } = await adminApi.put("/admin/credentials", form);
      setSaved(data);
      setForm(data);
      toast.success("Sign-in details saved");
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <Card title="Sign-in details" desc="The password you use to open the owner console.">
      <form onSubmit={(e) => { e.preventDefault(); setConfirm(true); }} className="space-y-4 max-w-md" data-testid="owner-signin-form">
        <div className="space-y-2">
          <Label>Password</Label>
          <div className="flex gap-2">
            <Input type={show ? "text" : "password"} required minLength={8} maxLength={128} value={form.password} onChange={set("password")} data-testid="owner-password-input" />
            <Button type="button" variant="outline" size="icon" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} data-testid="owner-password-toggle">
              {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </Button>
          </div>
          <p className="text-xs text-[var(--muted)]">At least 8 characters.</p>
        </div>
        <Button type="submit" disabled={!dirty} className="rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d] text-white" data-testid="owner-signin-save-button">Save sign-in details</Button>
      </form>
      <ConfirmDialog open={confirm} onOpenChange={setConfirm} onConfirm={save} confirmLabel="Save changes" testid="owner-signin-confirm"
        title="Save new sign-in details?"
        description={<ul className="list-disc pl-5 space-y-1">
          {saved && form.password !== saved.password && <li>Password changes. Use the new one next time you sign in.</li>}
        </ul>} />
    </Card>
  );
};

export default function OwnerSettings() {
  const { admin, setAdmin, theme, setTheme } = useOutletContext();
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <div className="text-xs uppercase tracking-[0.2em] text-[var(--accent)] font-semibold">Owner console</div>
        <h1 className="font-semibold text-4xl mt-2">Settings</h1>
      </div>
      <Appearance theme={theme} setTheme={setTheme} />
      <Profile admin={admin} setAdmin={setAdmin} />
      <SignIn />
    </div>
  );
}
