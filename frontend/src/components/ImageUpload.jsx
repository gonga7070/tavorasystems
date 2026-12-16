import { useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, X } from "lucide-react";
import { adminApi, errMsg, imgSrc } from "@/lib/api";

export const ImageUpload = ({ value, onChange, testid, className = "h-32 w-32", api = adminApi, uploadUrl = "/admin/upload" }) => {
  const ref = useRef(null);
  const [busy, setBusy] = useState(false);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const { data } = await api.post(uploadUrl, fd);
      onChange(data.url);
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  };

  return (
    <div className={`relative ${className}`}>
      <button type="button" onClick={() => ref.current?.click()} data-testid={testid}
        className="h-full w-full rounded-xl border border-dashed border-[var(--line)] bg-[var(--paper)] overflow-hidden grid place-items-center hover:border-[var(--ink)] transition-colors">
        {value ? <img src={imgSrc(value)} alt="" className="h-full w-full object-cover" />
          : <span className="flex flex-col items-center gap-1 text-xs text-[var(--muted)]"><ImagePlus className="h-5 w-5" />{busy ? "Uploading…" : "Upload"}</span>}
      </button>
      {value && (
        <button type="button" onClick={() => onChange("")} data-testid={`${testid}-remove`} className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-[var(--ink)] text-white grid place-items-center">
          <X className="h-3 w-3" />
        </button>
      )}
      {busy && value && <div className="absolute inset-0 bg-white/70 grid place-items-center text-xs rounded-xl">Uploading…</div>}
      <input ref={ref} type="file" accept="image/*" className="hidden" onChange={pick} />
    </div>
  );
};
