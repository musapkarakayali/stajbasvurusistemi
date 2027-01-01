"use client";

import { useEffect, useState } from "react";

type Sheet = { name: string; rows: string[][]; truncated: boolean };

export function SheetPreview({ url }: { url: string }) {
  const [sheets, setSheets] = useState<Sheet[] | null>(null);
  const [selected, setSelected] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch(url + "?preview=sheet", { cache:"no-store", signal: controller.signal })
      .then(async res => {
        if (!res.ok) throw new Error();
        const data = await res.json();
        if (!controller.signal.aborted) setSheets(data.sheets ?? []);
      })
      .catch(() => { if (!controller.signal.aborted) setSheets([]); });
    return () => controller.abort();
  }, [url]);
  if (!sheets) return <p role="status" className="p-6 text-sm">Excel açılıyor…</p>;
  const sheet = sheets[selected];
  if (!sheet) return <p role="alert" className="p-5 text-sm text-amber-800">Önizleme açılamadı. Dosyayı indirip kontrol edin.</p>;
  // The bureau template has grouped headers above the field names.
  const vertical = sheet.rows.length === 3 && sheet.rows[1].length >= 10;
  const rows = vertical ? sheet.rows[1].map((label,i)=>[label || sheet.rows[0][i],sheet.rows[2][i]]) : sheet.rows;
  return <section className="min-w-0 rounded-lg border border-slate-200">
    <header className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-xs">
      <strong>Excel önizlemesi</strong>
      <select aria-label="Çalışma sayfası" value={selected} onChange={e=>setSelected(Number(e.target.value))}>
        {sheets.map((s,i)=><option key={i} value={i}>{s.name}</option>)}
      </select>
    </header>
    <div className="max-h-[65vh] overflow-auto">
      <table className="w-full text-left text-sm">
        {vertical && <thead className="sticky top-0 bg-slate-100 text-xs"><tr><th className="p-3">Alan</th><th className="p-3">Belgedeki bilgi</th></tr></thead>}
        <tbody>{rows.map((row,i)=><tr key={i} className="border-t border-slate-100 even:bg-slate-50">
          {row.map((v,j)=><td key={j} className="min-w-28 max-w-sm px-3 py-2 align-top break-words whitespace-pre-line first:font-medium">{v || "—"}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
    {sheet.truncated && <p className="p-2 text-xs">Önizleme sınırlı. Tüm veriler için dosyayı indirin.</p>}
  </section>;
}
