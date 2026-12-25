import { Calculator, ShieldCheck } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CALENDAR_EVENT_TYPES } from "@/lib/constants";
import { loadCalendarContext } from "@/lib/calendar/service";
import { addWorkDays, countWorkDays, formatTr, formatTrLong, nextWorkDay, toKey, validateInternshipDates } from "@/lib/calendar/engine";
import { getSetting } from "@/lib/settings";
import { Alert, Badge, Card, Field, PageHeader, btnClass } from "@/components/ui";

export const metadata = { title: "Akademik takvim" };

export default async function CalendarPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageUser();
  const sp = await searchParams;
  const [events, ctx, notes, types] = await Promise.all([db.calendarEvent.findMany({ orderBy: { startDate: "asc" } }), loadCalendarContext(), getSetting("calendar.notes"), db.internshipType.findMany({ where: { isActive: true } })]);
  const sat = sp.cumartesi === "1";
  const start = sp.baslangic;
  const days = Number(sp.gun) || null;
  const end = sp.bitis;
  let result: React.ReactNode = null;
  if (start && days) {
    const s = nextWorkDay(start, ctx, sat);
    const e = addWorkDays(s, days, ctx, sat);
    const c = e ? countWorkDays(s, e, ctx, sat) : null;
    result = (
      <div className="space-y-2">
        {s !== start && <p className="text-sm text-amber-700">{formatTr(start)} iş günü değil; hesap ilk iş günü olan {formatTr(s)} ile başlatıldı.</p>}
        <p className="text-sm">
          <strong>{formatTrLong(s)}</strong> tarihinde başlayan <strong>{days} iş günlük</strong> staj, <strong className="text-brand-700">{e ? formatTrLong(e) : "hesaplanamadı"}</strong> tarihinde tamamlanır.
        </p>
        {c && c.skippedHolidays.length > 0 && (
          <ul className="text-xs text-slate-500">
            {c.skippedHolidays.map((h) => (
              <li key={h.date}>
                • {formatTr(h.date)} – {h.reason} (iş günü sayılmadı)
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  } else if (start && end) {
    const type = types.find((t) => t.id === sp.tur);
    const v = validateInternshipDates({ start, end, includeSaturday: sat, requiredWorkDays: type?.requiredWorkDays }, ctx);
    result = (
      <div className="space-y-2">
        <p className="text-sm">
          {formatTr(start)} – {formatTr(end)} arası: <strong className="text-brand-700">{v.workDays} iş günü</strong>
          {sat ? " (Cumartesi dahil)" : ""}
        </p>
        <ul className="space-y-0.5 text-xs">
          {v.issues.map((i, k) => (
            <li key={k} className={i.level === "error" ? "text-red-700" : i.level === "warning" ? "text-amber-700" : "text-slate-500"}>
              • {i.message}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const today = toKey(new Date());
  const upcoming = events.filter((e) => toKey(e.endDate) >= today);
  const past = events.filter((e) => toKey(e.endDate) < today);

  return (
    <div className="space-y-6">
      <PageHeader title="Akademik takvim ve staj tarih hesaplayıcı" description="Tüm tarih hesapları, yetkililerin girdiği takvim kayıtlarından kural tabanlı olarak yapılır; yapay zekâ kullanılmaz." />
      <Card title={<span className="flex items-center gap-2"><Calculator className="h-4 w-4 text-brand-600" /> Tarih hesaplayıcı</span>} description="Resmî tatiller ve hafta sonları otomatik çıkarılır.">
        <div className="grid gap-6 lg:grid-cols-2">
          <form className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div className="text-sm font-medium">Bitiş tarihini hesapla</div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Başlangıç">
                <input type="date" name="baslangic" required defaultValue={sp.baslangic} className="input" />
              </Field>
              <Field label="İş günü sayısı">
                <input type="number" name="gun" min={1} max={200} required defaultValue={sp.gun ?? types[0]?.requiredWorkDays ?? 20} className="input" />
              </Field>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="cumartesi" value="1" defaultChecked={sat} /> Cumartesi çalışılacak
            </label>
            <button className={btnClass("primary", "sm")}>Hesapla</button>
          </form>
          <form className="space-y-3 rounded-lg border border-slate-200 p-4">
            <div className="text-sm font-medium">Tarih aralığını kontrol et</div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Başlangıç">
                <input type="date" name="baslangic" required defaultValue={sp.baslangic} className="input" />
              </Field>
              <Field label="Bitiş">
                <input type="date" name="bitis" required defaultValue={sp.bitis} className="input" />
              </Field>
            </div>
            <Field label="Staj türü">
              <select name="tur" defaultValue={sp.tur} className="input">
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} {t.requiredWorkDays ? `(${t.requiredWorkDays} iş günü${t.ruleSource?.includes("VARSAYIM") ? ", varsayım" : ""})` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="cumartesi" value="1" defaultChecked={sat} /> Cumartesi çalışılacak
            </label>
            <button className={btnClass("secondary", "sm")}>Kontrol et</button>
          </form>
        </div>
        {result && <div className="mt-4 rounded-lg bg-brand-50 p-4">{result}</div>}
        <p className="mt-3 text-xs text-slate-400">{notes}</p>
      </Card>

      {ctx.unverifiedCount > 0 && (
        <Alert tone="amber" icon={<ShieldCheck className="h-4 w-4" />}>
          “Doğrulanmadı” işaretli kayıtlar örnek/tahmini veridir ve yetkili onayı beklemektedir. Dinî bayramlar gibi her yıl değişen tatiller yetkili tarafından girilmeden hesaplara dahil edilmez.
        </Alert>
      )}

      <Card title="Takvim kayıtları" bodyClassName="p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Etkinlik</th>
              <th>Tür</th>
              <th>Kaynak</th>
            </tr>
          </thead>
          <tbody>
            {[...upcoming, ...past].map((e) => (
              <tr key={e.id} className={toKey(e.endDate) < today ? "opacity-50" : ""}>
                <td className="whitespace-nowrap">
                  {formatTr(e.startDate)}
                  {toKey(e.endDate) !== toKey(e.startDate) && ` – ${formatTr(e.endDate)}`}
                </td>
                <td>{e.title}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    <Badge tone={CALENDAR_EVENT_TYPES[e.type]?.tone}>{CALENDAR_EVENT_TYPES[e.type]?.label}</Badge>
                    {e.isVerified ? <Badge tone="green">Doğrulandı</Badge> : <Badge tone="amber">Doğrulanmadı</Badge>}
                  </div>
                </td>
                <td className="text-xs text-slate-500">{e.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
