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

export function DemoAccounts() {
  const fill = (email: string) => {
    (document.getElementById("login-email") as HTMLInputElement).value = email;
    (document.getElementById("login-password") as HTMLInputElement).value = "Demo123!";
  };
  return (
    <div className="mt-8 rounded-xl border border-slate-200 bg-white p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">Demo hesapları</span>
        <span className="text-xs text-slate-400">parola: Demo123!</span>
      </div>
      <ul className="max-h-64 space-y-1 overflow-y-auto">
        {ACCOUNTS.map((a) => (
          <li key={a.email}>
            <button type="button" onClick={() => fill(a.email)} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-slate-50">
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
