import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Pencil, Trash2, Leaf } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { adminApi, errMsg, imgSrc, price } from "@/lib/api";
import { ItemDialog } from "./ItemDialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

const CategoryForm = ({ rid, onDone }) => {
  const [name, setName] = useState("");
  const [kind, setKind] = useState("food");
  const add = async (e) => {
    e.preventDefault();
    try {
      await adminApi.post(`/admin/restaurants/${rid}/categories`, { name, kind });
      setName("");
      onDone();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <form onSubmit={add} className="flex gap-2" data-testid="add-category-form">
      <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="New category" data-testid="category-name-input" />
      <Select value={kind} onValueChange={setKind}>
        <SelectTrigger className="w-28" data-testid="category-kind-select"><SelectValue /></SelectTrigger>
        <SelectContent><SelectItem value="food">Food</SelectItem><SelectItem value="kids">Kids</SelectItem><SelectItem value="drink">Drink</SelectItem></SelectContent>
      </Select>
      <Button type="submit" size="icon" className="shrink-0 bg-[var(--ink)]" data-testid="add-category-button"><Plus className="h-4 w-4" /></Button>
    </form>
  );
};

const ItemRow = ({ item, currency, onEdit, onChanged }) => {
  const toggle = async (available) => {
    await adminApi.put(`/admin/items/${item.id}`, { ...item, available });
    onChanged();
  };
  const remove = async () => {
    try {
      await adminApi.delete(`/admin/items/${item.id}`);
      toast.success(`"${item.name}" deleted`);
      onChanged();
    } catch (err) {
      toast.error(errMsg(err));
    }
  };
  return (
    <div className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 p-4 border-t border-[var(--line)] first:border-t-0" data-testid={`menu-item-row-${item.id}`}>
      {item.image_url ? <img src={imgSrc(item.image_url)} alt="" className="h-14 w-14 rounded-lg object-cover" /> : <div className="h-14 w-14 rounded-lg bg-[var(--paper)]" />}
      <div className="flex-1 min-w-[9rem]">
        <div className="font-semibold truncate">{item.name}{item.vegan && <Leaf className="inline-block h-4 w-4 ml-1.5 -mt-0.5 text-green-600" aria-label="Vegan" />}</div>
        <div className="text-xs text-[var(--muted)] truncate">{item.description}</div>
      </div>
      <div className="font-mono-d text-sm sm:w-24 sm:text-right ml-auto sm:ml-0">{price(item.price, currency)}</div>
      <Switch checked={item.available} onCheckedChange={toggle} className="owner-switch" data-testid={`item-available-${item.id}`} />
      <button onClick={() => onEdit(item)} className="p-2 hover:bg-[var(--paper)] rounded-lg" data-testid={`edit-item-${item.id}`}><Pencil className="h-4 w-4" /></button>
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <button aria-label={`Delete ${item.name}`} className="h-10 w-10 grid place-items-center hover:bg-red-50 text-red-700 rounded-lg" data-testid={`delete-item-${item.id}`}><Trash2 className="h-4 w-4" /></button>
        </AlertDialogTrigger>
        <AlertDialogContent data-testid={`delete-item-dialog-${item.id}`}>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{item.name}"?</AlertDialogTitle>
            <AlertDialogDescription>It will be removed from the menu for good. To hide it for a while, switch it off instead.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel data-testid={`delete-item-keep-${item.id}`}>Keep it</AlertDialogCancel>
            <AlertDialogAction onClick={remove} className="bg-red-600 hover:bg-red-700 text-white" data-testid={`delete-item-confirm-${item.id}`}>Yes, delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export const MenuTab = ({ r }) => {
  const [menu, setMenu] = useState({ categories: [], items: [] });
  const [active, setActive] = useState(null);
  const [editing, setEditing] = useState(null);

  const load = useCallback(async () => {
    const { data } = await adminApi.get(`/admin/restaurants/${r.id}/menu`);
    setMenu(data);
    setActive((a) => (a && data.categories.some((c) => c.id === a) ? a : data.categories[0]?.id || null));
  }, [r.id]);

  useEffect(() => {
    load();
  }, [load]);

  const delCat = async (c) => {
    if (!window.confirm(`Delete "${c.name}" and all its items?`)) return;
    await adminApi.delete(`/admin/categories/${c.id}`);
    load();
  };
  const renameCat = async (c) => {
    const name = window.prompt("Category name", c.name);
    if (!name) return;
    await adminApi.put(`/admin/categories/${c.id}`, { name, kind: c.kind, sort_order: c.sort_order });
    load();
  };

  const items = menu.items.filter((i) => i.category_id === active);
  const cat = menu.categories.find((c) => c.id === active);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[320px_minmax(0,1fr)] gap-6">
      <div className="rounded-2xl border border-[var(--line)] bg-white p-4 space-y-3 h-fit">
        <div className="text-xs uppercase tracking-[0.15em] text-[var(--muted)] px-1">Categories</div>
        {menu.categories.map((c) => (
          <div key={c.id} onClick={() => setActive(c.id)} data-testid={`category-${c.id}`}
            className={`group flex items-center gap-2 rounded-xl px-3 py-2.5 cursor-pointer transition-colors ${active === c.id ? "bg-[var(--ink)] text-white" : "hover:bg-[var(--paper)]"}`}>
            <span className="flex-1 font-medium truncate">{c.name}</span>
            <Badge variant="outline" className={`text-[10px] ${active === c.id ? "border-white/30 text-white" : ""}`}>{c.kind}</Badge>
            <button onClick={(e) => { e.stopPropagation(); renameCat(c); }} className="opacity-60 hover:opacity-100" data-testid={`rename-category-${c.id}`}><Pencil className="h-3.5 w-3.5" /></button>
            <button onClick={(e) => { e.stopPropagation(); delCat(c); }} className="opacity-60 hover:opacity-100" data-testid={`delete-category-${c.id}`}><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        <CategoryForm rid={r.id} onDone={load} />
      </div>
      <div className="rounded-2xl border border-[var(--line)] bg-white">
        <div className="flex items-center justify-between p-5 border-b border-[var(--line)]">
          <h3 className="font-display font-semibold text-xl">{cat ? cat.name : "Add a category to start"}</h3>
          {cat && <Button onClick={() => setEditing({ category_id: cat.id })} className="rounded-full bg-[var(--accent)] hover:bg-[#3d9a5d]" data-testid="add-item-button"><Plus className="h-4 w-4 mr-1" /> Add item</Button>}
        </div>
        {items.map((i) => <ItemRow key={i.id} item={i} currency={r.currency} onEdit={setEditing} onChanged={load} />)}
        {cat && !items.length && <div className="p-12 text-center text-[var(--muted)] text-sm">No items in this category yet.</div>}
      </div>
      <ItemDialog rid={r.id} item={editing} categories={menu.categories} onClose={() => setEditing(null)} onSaved={load} />
    </div>
  );
};
