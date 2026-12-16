import { useState } from "react";
import { toast } from "sonner";
import { Switch } from "@/components/ui/switch";
import { Moon, Pencil, Plus, Sun } from "lucide-react";
import { errMsg, imgSrc, price } from "@/lib/api";
import { ItemDialog } from "@/pages/admin/ItemDialog";

export const StaffMenu = ({ api, menu, currency, onChanged, dark, menuTheme = "light" }) => {
  const [busyId, setBusyId] = useState(null);
  const [editing, setEditing] = useState(null);
  const toggle = async (item, soldOut) => {
    setBusyId(item.id);
    try {
      await api.patch(`/staff/items/${item.id}`, { sold_out: soldOut });
      toast.success(soldOut ? `${item.name} marked sold out` : `${item.name} is available again`);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setBusyId(null);
    }
  };
  const setMenuTheme = async (menu_theme) => {
    try {
      await api.put("/staff/menu-theme", { menu_theme });
      toast.success(menu_theme === "dark" ? "Table menu set to dark mode" : "Table menu set to light mode");
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  const card = dark ? "bg-[#1c1d19] border-white/15" : "bg-white border-[var(--line)]";
  const soldCount = menu.items.filter((i) => i.available && i.sold_out).length;
  const [allBusy, setAllBusy] = useState(false);
  const markAll = async () => {
    setAllBusy(true);
    try {
      const { data } = await api.post("/staff/items/all-available");
      toast.success(`${data.updated} item${data.updated === 1 ? "" : "s"} available again`);
      onChanged();
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setAllBusy(false);
    }
  };

  return (
    <div className="space-y-8" data-testid="staff-menu">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-semibold">Table menu appearance</span>
        <div className={`flex rounded-full p-1 border ${dark ? "border-white/10 bg-black/30" : "border-[var(--line)] bg-[#ececee]"}`} data-testid="staff-menu-theme">
          {[["light", "Light", Sun], ["dark", "Dark", Moon]].map(([k, l, Icon]) => (
            <button key={k} onClick={() => setMenuTheme(k)} aria-pressed={menuTheme === k} data-testid={`staff-menu-theme-${k}`}
              className={`h-9 px-4 rounded-full text-sm font-medium flex items-center gap-1.5 transition-colors ${menuTheme === k ? (dark ? "bg-[#3a3a40] text-white ring-1 ring-white/10" : "bg-white text-[#18181b] ring-1 ring-black/10") : "opacity-60 hover:opacity-100"}`}>
              <Icon className="h-4 w-4" /> {l}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm opacity-70">Switch an item to <b>Sold out</b> and customers will see it greyed out and can't order it.</p>
        <button onClick={markAll} disabled={!soldCount || allBusy} data-testid="mark-all-available-button"
          className={`h-11 px-5 rounded-full text-sm font-semibold border transition-[opacity,transform] active:scale-95 disabled:opacity-40 ${dark ? "bg-[#2a2a2e] text-white border-white/15" : "bg-white text-[#18181b] border-[var(--line)]"}`}>
          {allBusy ? "Updating…" : soldCount ? `Mark all available (${soldCount} sold out)` : "All items available"}
        </button>
      </div>
      {menu.categories.map((c) => {
        const items = menu.items.filter((i) => i.category_id === c.id && i.available);
        return (
          <section key={c.id}>
            <div className="flex items-center justify-between gap-3 mb-3">
              <h3 className="font-semibold text-xl">{c.name}</h3>
              <button onClick={() => setEditing({ category_id: c.id })} data-testid={`staff-add-item-${c.id}`}
                className={`h-10 px-4 rounded-full text-sm font-semibold border flex items-center gap-1.5 transition-transform active:scale-95 ${dark ? "bg-[#2a2a2e] text-white border-white/15" : "bg-white text-[#18181b] border-[var(--line)]"}`}>
                <Plus className="h-4 w-4" /> Add dish
              </button>
            </div>
            {!items.length && <p className="text-sm opacity-60">No dishes in this category yet.</p>}
            <div className={`rounded-lg border divide-y ${items.length ? "" : "hidden"} ${dark ? "divide-white/10" : "divide-[var(--line)]"} ${card}`}>
              {items.map((i) => (
                <div key={i.id} className={`flex items-center gap-4 p-3 ${i.sold_out ? "opacity-60" : ""}`} data-testid={`staff-menu-item-${i.id}`}>
                  {i.image_url ? <img src={imgSrc(i.image_url)} alt="" className="h-12 w-12 rounded-md object-cover" /> : <div className="h-12 w-12 rounded-md bg-black/10" />}
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{i.name}</div>
                    <div className="text-xs opacity-70 font-mono-d">{price(i.price, currency)}</div>
                  </div>
                  {i.sold_out && <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-red-600 text-white" data-testid={`staff-sold-out-badge-${i.id}`}>Sold out</span>}
                  <button onClick={() => setEditing(i)} aria-label={`Edit ${i.name}`} data-testid={`staff-edit-item-${i.id}`}
                    className="h-10 w-10 shrink-0 rounded-full border border-current/20 grid place-items-center opacity-70 hover:opacity-100 transition-opacity">
                    <Pencil className="h-4 w-4" />
                  </button>
                  <label className="flex items-center gap-2 text-sm shrink-0">
                    <span className="hidden sm:inline">Sold out</span>
                    <Switch checked={!!i.sold_out} disabled={busyId === i.id} onCheckedChange={(v) => toggle(i, v)} aria-label={`Sold out: ${i.name}`} className="data-[state=checked]:bg-red-600" data-testid={`sold-out-switch-${i.id}`} />
                  </label>
                </div>
              ))}
            </div>
          </section>
        );
      })}
      <ItemDialog item={editing} categories={menu.categories} onClose={() => setEditing(null)} onSaved={onChanged} api={api} base="staff" contentClass="kiosk" />
    </div>
  );
};
