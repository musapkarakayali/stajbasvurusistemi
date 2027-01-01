"use client";

const ACCOUNTS = [
  { group: "Komisyon", email: "komisyon@demo.edu.tr", note: "Komisyon başkanı" },
  { group: "Öğrenci", email: "elif.yilmaz@ogr.demo.edu.tr", note: "Eksiksiz başvuru, incelemede" },
  { group: "Öğrenci", email: "zeynep.arslan@ogr.demo.edu.tr", note: "İmza alanı silik örnek belge" },
  { group: "Öğrenci", email: "mert.sahin@ogr.demo.edu.tr", note: "Silik kaşeli örnek belge" },
  { group: "Öğrenci", email: "hakan.demir@ogr.demo.edu.tr", note: "Taslak başvuru (test yüklemeleri için)" },
  { group: "Öğrenci", email: "irem.sen@ogr.demo.edu.tr", note: "Staj devam ediyor → defter yükleme" },
  { group: "Öğrenci", email: "tolga.ay@ogr.demo.edu.tr", note: "Defter sayfa düzeltmesi bekleniyor" },
  { group: "Danışman", email: "danisman@demo.edu.tr", note: "Danışman paneli" },
  { group: "Yönetici", email: "admin@demo.edu.tr", note: "Sistem yöneticisi" },
];

export function DemoAccounts({ starters, onSelect, selected, disabled }: {
  starters: {email:string; count:number}[];
  onSelect: (email: string, password: string) => void;
  selected: string;
  disabled: boolean;
}) {
  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">Demo hesapları</span>
        <span className="text-xs text-slate-400">parola: Demo123!</span>
      </div>
      <p className="mb-2 text-xs text-slate-500">Hesabı seçin, ardından Giriş yap düğmesine basın.</p>
      {starters.map(s => (
        <button key={s.email} type="button" disabled={disabled} onClick={() => onSelect(s.email, "Demo123!")}
          aria-pressed={selected === s.email}
          className="mb-2 block w-full rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-left text-xs text-brand-800 hover:border-brand-400 aria-pressed:ring-2 aria-pressed:ring-brand-500">
          <strong className="block">{s.count ? "Öğrenci · Başvurularıma devam et" : "İlk başvurumu dene · 0 başvuru"}</strong>
          <span>{s.email}</span>
        </button>
      ))}
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {ACCOUNTS.map((a) => (
          <li key={a.email}>
            <button type="button" disabled={disabled} aria-pressed={selected === a.email} onClick={() => onSelect(a.email, "Demo123!")} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-50 aria-pressed:bg-brand-50 disabled:opacity-60">
              <div className="flex items-center gap-2 text-xs">
                <span className="w-16 shrink-0 font-medium text-brand-700">{a.group}</span>
                <span className="truncate text-slate-700">{a.email}</span>
              </div>
              <div className="pl-[4.5rem] text-[11px] text-slate-400">{a.note}</div>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
