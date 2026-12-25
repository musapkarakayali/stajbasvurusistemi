"use client";

import { useRef, useState } from "react";
import { FileText, UploadCloud, X, FileSpreadsheet, Image as ImageIcon } from "lucide-react";
import { cx } from "./ui";
import { fmtBytes } from "@/lib/format";

/**
 * Sürükle-bırak dosya seçici. Seçilen PDF/görsel anında tarayıcıda önizlenir
 * (dosya sunucuya gönderilmeden önce). Form gönderildiğinde dosya "name" alanıyla iletilir.
 */
export function FileDrop({ name, accept, maxSizeMb = 10, label, hint, required, compact }: { name: string; accept: string; maxSizeMb?: number; label?: string; hint?: string; required?: boolean; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);

  const pick = (f: File | null) => {
    setError(null);
    if (preview) URL.revokeObjectURL(preview);
    setPreview(null);
    if (!f) {
      setFile(null);
      return;
    }
    const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
    if (!accept.split(",").includes(ext)) {
      setError(`Bu alan için izin verilen biçimler: ${accept}`);
      setFile(null);
      if (input.current) input.current.value = "";
      return;
    }
    if (f.size > maxSizeMb * 1024 * 1024) {
      setError(`Dosya en fazla ${maxSizeMb} MB olabilir.`);
      setFile(null);
      if (input.current) input.current.value = "";
      return;
    }
    setFile(f);
    if (/\.(pdf|png|jpe?g)$/i.test(f.name)) setPreview(URL.createObjectURL(f));
  };

  const Icon = file?.name.endsWith(".xlsx") ? FileSpreadsheet : /\.(png|jpe?g)$/i.test(file?.name ?? "") ? ImageIcon : FileText;

  return (
    <div>
      {label && <span className="label">{label}</span>}
      <div
        className={cx(
          "relative flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed text-center transition",
          compact ? "px-3 py-3" : "px-4 py-6",
          drag ? "border-brand-500 bg-brand-50" : file ? "border-emerald-300 bg-emerald-50/40" : "border-slate-300 bg-slate-50 hover:border-brand-400 hover:bg-brand-50/40",
        )}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const f = e.dataTransfer.files?.[0];
          if (f && input.current) {
            const dt = new DataTransfer();
            dt.items.add(f);
            input.current.files = dt.files;
            pick(f);
          }
        }}
      >
        <input ref={input} type="file" name={name} accept={accept} required={required} className="sr-only" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
        {file ? (
          <div className="flex w-full items-center gap-3 text-left">
            <Icon className="h-8 w-8 shrink-0 text-emerald-600" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-slate-800">{file.name}</div>
              <div className="text-xs text-slate-500">{fmtBytes(file.size)} · yüklenmeye hazır</div>
            </div>
            <button
              type="button"
              className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-red-600"
              onClick={(e) => {
                e.stopPropagation();
                if (input.current) input.current.value = "";
                pick(null);
              }}
              aria-label="Dosyayı kaldır"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <>
            <UploadCloud className={cx("text-slate-400", compact ? "h-5 w-5" : "h-8 w-8")} />
            <div className="mt-1 text-sm text-slate-600">
              <span className="font-medium text-brand-700">Dosya seçin</span> veya sürükleyip bırakın
            </div>
            <div className="text-xs text-slate-400">
              {accept.replaceAll(",", ", ")} · en fazla {maxSizeMb} MB {hint ? `· ${hint}` : ""}
            </div>
          </>
        )}
      </div>
      {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      {preview && !compact && (
        <div className="mt-2 overflow-hidden rounded-lg border border-slate-200">
          {file?.name.toLowerCase().endsWith(".pdf") ? <iframe src={preview} className="h-72 w-full" title="Önizleme" /> : <img src={preview} alt="Önizleme" className="max-h-72 w-full object-contain" />}
        </div>
      )}
    </div>
  );
}
