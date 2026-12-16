import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Leaf } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ImageUpload } from "@/components/ImageUpload";
import { adminApi, errMsg } from "@/lib/api";

const blank = { name: "", description: "", price: "", image_url: "", available: true, vegan: false, sort_order: 0 };

export const ItemDialog = ({ rid, item, categories, onClose, onSaved, api = adminApi, base = "admin", contentClass = "" }) => {
  const [form, setForm] = useState(blank);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (item) setForm({ ...blank, ...item });
  }, [item]);

  const set = (k) => (e) => setForm({ ...form, [k]: e?.target ? e.target.value : e });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const body = { category_id: form.category_id, name: form.name, description: form.description, price: Number(form.price),
      image_url: form.image_url, available: form.available, vegan: !!form.vegan, sort_order: Number(form.sort_order) || 0 };
    try {
      if (item.id) await api.put(`/${base}/items/${item.id}`, body);
      else await api.post(base === "admin" ? `/admin/restaurants/${rid}/items` : "/staff/items", body);
      toast.success("Menu item saved");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!item} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={`sm:max-w-lg ${contentClass}`}>
        <DialogHeader><DialogTitle className="font-display text-2xl">{item?.id ? "Edit item" : "New menu item"}</DialogTitle></DialogHeader>
        <form onSubmit={save} className="space-y-4" data-testid="item-form">
          <div className="flex gap-4">
            <div className="shrink-0 space-y-1.5">
              <Label>Photo <span className="text-[var(--muted)] font-normal">(optional)</span></Label>
              <ImageUpload value={form.image_url} onChange={set("image_url")} testid="item-image-upload" className="h-28 w-28" api={api} uploadUrl={`/${base}/upload`} />
            </div>
            <div className="flex-1 space-y-3">
              <div className="space-y-1.5"><Label>Name</Label><Input required value={form.name} onChange={set("name")} data-testid="item-name-input" /></div>
              <div className="space-y-1.5"><Label>Price</Label><Input required type="number" step="0.01" min="0" value={form.price} onChange={set("price")} data-testid="item-price-input" /></div>
            </div>
          </div>
          <div className="space-y-1.5"><Label>Description</Label><Textarea rows={2} value={form.description} onChange={set("description")} data-testid="item-description-input" /></div>
          <div className="grid grid-cols-2 gap-4 items-end">
            <div className="space-y-1.5"><Label>Category</Label>
              <Select value={form.category_id} onValueChange={set("category_id")}>
                <SelectTrigger data-testid="item-category-select"><SelectValue /></SelectTrigger>
                <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            {base === "admin" && <label className="flex items-center gap-3 h-10"><Switch checked={form.available} onCheckedChange={set("available")} data-testid="item-available-switch" /> Available</label>}
          </div>
          <label className="flex items-center gap-3"><Switch checked={!!form.vegan} onCheckedChange={set("vegan")} data-testid="item-vegan-switch" /> <Leaf className="h-4 w-4 text-green-600" /> Vegan</label>
          <Button type="submit" disabled={busy} className="w-full rounded-full h-11 bg-[var(--ink)] hover:bg-black" data-testid="item-save-button">{busy ? "Saving…" : "Save item"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
};
