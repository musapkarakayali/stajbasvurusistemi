import { addWorkDays, countWorkDays, formatTr, formatTrLong, isWorkDay, nextWorkDay, toKey, type CalendarContext } from "../calendar/engine";
import { findDates, normalizeTr } from "../validators";
import type { CalEvent } from "../calendar/engine";

/**
 * Tarih sorularını deterministik takvim motoruyla yanıtlar. Dil modeli kullanılmaz.
 * null dönerse soru bir tarih hesabı değildir.
 */
export function answerCalendarQuestion(question: string, ctx: CalendarContext, events: (CalEvent & { isVerified?: boolean })[], todayKey = toKey(new Date())): string | null {
  const q = normalizeTr(question);
  const dates = findDates(question);
  const sat = /cumartesi (dahil|haric degil)|cumartesileri de|cumartesi calis/.test(q);
  const numMatch = q.match(/(\d{1,3})\s*(is\s*gunu|isgunu|gun)/);
  const unverifiedNote = ctx.unverifiedCount > 0 ? "\n\nNot: Takvimde yetkili tarafından henüz doğrulanmamış kayıtlar bulunuyor; kesin bilgi için komisyon duyurularını takip ediniz." : "";
  const satNote = sat ? " (Cumartesi iş günü sayıldı)" : " (Cumartesi ve Pazar iş günü sayılmadı)";

  if (dates.length >= 2 && /(kac|sayisi|arasi|arasinda|toplam)/.test(q)) {
    const [s, e] = dates[0] <= dates[1] ? [dates[0], dates[1]] : [dates[1], dates[0]];
    const c = countWorkDays(s, e, ctx, sat);
    const hol = c.skippedHolidays.length ? ` Aradaki resmî tatiller: ${c.skippedHolidays.map((h) => `${formatTr(h.date)} (${h.reason})`).join(", ")}.` : "";
    return `${formatTr(s)} – ${formatTr(e)} arası ${c.calendarDays} takvim günü ve ${c.workDays} iş günüdür${satNote}.${hol}${unverifiedNote}`;
  }

  if (dates.length >= 1 && numMatch && /(biter|bitis|bitecek|ne zaman|hangi tarih|son gun)/.test(q)) {
    const n = Number(numMatch[1]);
    const start = nextWorkDay(dates[0], ctx, sat);
    const end = addWorkDays(start, n, ctx, sat);
    if (!end) return null;
    const c = countWorkDays(start, end, ctx, sat);
    const shifted = start !== dates[0] ? ` ${formatTr(dates[0])} iş günü olmadığı için başlangıç ${formatTrLong(start)} kabul edildi.` : "";
    const hol = c.skippedHolidays.length ? ` Hesaba katılan resmî tatiller: ${c.skippedHolidays.map((h) => `${formatTr(h.date)} (${h.reason})`).join(", ")}.` : "";
    return `${formatTrLong(start)} tarihinde başlayan ${n} iş günlük staj ${formatTrLong(end)} günü tamamlanır${satNote}.${shifted}${hol}${unverifiedNote}`;
  }

  if (dates.length >= 1 && /(tatil|is gunu|calisma gunu|staj yap|baslayabilir|uygun mu|resmi)/.test(q)) {
    const d = dates[0];
    const r = isWorkDay(d, ctx, sat);
    const exam = ctx.exams.find((x) => d >= x.start && d <= x.end);
    const parts = [r.work ? `${formatTrLong(d)} bir iş günüdür.` : `${formatTrLong(d)} iş günü değildir (${r.reason}).`];
    if (ctx.halfHolidays.has(d)) parts.push(`Bu tarih yarım gün tatildir (${ctx.halfHolidays.get(d)}).`);
    if (exam) parts.push(`Bu tarih "${exam.title}" dönemine denk geliyor.`);
    if (ctx.windows.length) {
      const w = ctx.windows.find((x) => d >= x.start && d <= x.end);
      parts.push(w ? `Tanımlı staj dönemi içinde (${w.title}).` : "Tanımlı staj dönemlerinin dışında.");
    }
    return parts.join(" ") + unverifiedNote;
  }

  const upcoming = events.filter((e) => toKey(e.endDate) >= todayKey).sort((a, b) => toKey(a.startDate).localeCompare(toKey(b.startDate)));
  const fmt = (e: CalEvent & { isVerified?: boolean }) => {
    const s = toKey(e.startDate);
    const en = toKey(e.endDate);
    return `• ${e.title}: ${s === en ? formatTr(s) : `${formatTr(s)} – ${formatTr(en)}`}${e.isVerified ? "" : " (doğrulanmamış)"}`;
  };

  if (/(resmi tatil|tatiller|bayram)/.test(q)) {
    const list = upcoming.filter((e) => e.type === "HOLIDAY" || e.type === "HALF_HOLIDAY").slice(0, 10);
    if (!list.length) return "Sistemde yaklaşan bir resmî tatil kaydı bulunmuyor. Takvim yetkili tarafından güncellendiğinde burada görünecektir.";
    return `Takvimde kayıtlı yaklaşan resmî tatiller:\n${list.map(fmt).join("\n")}${unverifiedNote}`;
  }
  if (/(sinav|final|vize|butunleme)/.test(q)) {
    const list = upcoming.filter((e) => e.type === "EXAM");
    if (!list.length) return "Sınav dönemi tarihleri henüz sisteme girilmemiş veya ilan edilmemiştir. İlan edildiğinde akademik takvimde yayınlanacaktır.";
    return `Kayıtlı sınav dönemleri:\n${list.map(fmt).join("\n")}${unverifiedNote}`;
  }
  if (/(akademik takvim|donem|staj donemi|ne zaman staj|hangi tarihlerde staj|son basvuru|teslim tarihi)/.test(q)) {
    const list = upcoming.filter((e) => ["SEMESTER", "INTERNSHIP_WINDOW", "DEADLINE", "EXAM"].includes(e.type)).slice(0, 10);
    if (!list.length) return "Akademik takvimde yaklaşan bir kayıt bulunmuyor. Takvim yayınlandığında burada görünecektir.";
    return `Akademik takvimde yaklaşan kayıtlar:\n${list.map(fmt).join("\n")}${unverifiedNote}`;
  }
  return null;
}
