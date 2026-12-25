/**
 * Akademik takvim ve iş günü hesaplama motoru.
 *
 * Tamamen deterministiktir: tarihler yalnızca veritabanındaki takvim kayıtlarından ve
 * yönetici ayarlarından hesaplanır. Hiçbir tarih bilgisi bir dil modelinden alınmaz.
 * Tüm tarihler UTC gece yarısı (YYYY-MM-DD) olarak işlenir; saat dilimi kayması olmaz.
 */

export type CalEvent = {
  type: string; // HOLIDAY | HALF_HOLIDAY | EXAM | SEMESTER | INTERNSHIP_WINDOW | DEADLINE | OTHER
  title: string;
  startDate: Date | string;
  endDate: Date | string;
  isVerified?: boolean;
  source?: string | null;
};

export type CalendarContext = {
  workWeek: number[]; // 0=Pazar ... 6=Cumartesi
  holidays: Map<string, string>; // tarih → tatil adı
  halfHolidays: Map<string, string>;
  exams: { start: string; end: string; title: string }[];
  windows: { start: string; end: string; title: string; verified: boolean }[];
  unverifiedCount: number;
};

export type DateIssue = {
  code: string;
  level: "error" | "warning" | "info";
  message: string;
};

const DAY_NAMES = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

export function toKey(d: Date | string): string {
  if (typeof d === "string") return d.slice(0, 10);
  return d.toISOString().slice(0, 10);
}

export function fromKey(key: string): Date {
  return new Date(`${key}T00:00:00.000Z`);
}

export function addDays(key: string, n: number): string {
  const d = fromKey(key);
  d.setUTCDate(d.getUTCDate() + n);
  return toKey(d);
}

export function weekday(key: string): number {
  return fromKey(key).getUTCDay();
}

export function formatTr(key: string | Date): string {
  const k = typeof key === "string" ? key.slice(0, 10) : toKey(key);
  const [y, m, d] = k.split("-");
  return `${d}.${m}.${y}`;
}

export function formatTrLong(key: string): string {
  return `${formatTr(key)} ${DAY_NAMES[weekday(key)]}`;
}

export function buildContext(events: CalEvent[], workWeek: number[] = [1, 2, 3, 4, 5]): CalendarContext {
  const holidays = new Map<string, string>();
  const halfHolidays = new Map<string, string>();
  const exams: CalendarContext["exams"] = [];
  const windows: CalendarContext["windows"] = [];
  let unverifiedCount = 0;
  for (const e of events) {
    const start = toKey(e.startDate);
    const end = toKey(e.endDate);
    if (!e.isVerified) unverifiedCount++;
    if (e.type === "HOLIDAY" || e.type === "HALF_HOLIDAY") {
      const target = e.type === "HOLIDAY" ? holidays : halfHolidays;
      for (let k = start; k <= end; k = addDays(k, 1)) target.set(k, e.title);
    } else if (e.type === "EXAM") {
      exams.push({ start, end, title: e.title });
    } else if (e.type === "INTERNSHIP_WINDOW") {
      windows.push({ start, end, title: e.title, verified: !!e.isVerified });
    }
  }
  return { workWeek, holidays, halfHolidays, exams, windows, unverifiedCount };
}

export function isWorkDay(key: string, ctx: CalendarContext, includeSaturday = false) {
  const wd = weekday(key);
  const week = includeSaturday && !ctx.workWeek.includes(6) ? [...ctx.workWeek, 6] : ctx.workWeek;
  if (!week.includes(wd)) return { work: false, reason: DAY_NAMES[wd] };
  const h = ctx.holidays.get(key);
  if (h) return { work: false, reason: h };
  return { work: true, reason: null as string | null };
}

export function countWorkDays(startKey: string, endKey: string, ctx: CalendarContext, includeSaturday = false) {
  let workDays = 0;
  const skippedHolidays: { date: string; reason: string }[] = [];
  const halfDays: { date: string; reason: string }[] = [];
  if (endKey < startKey) return { workDays: 0, calendarDays: 0, skippedHolidays, halfDays };
  let calendarDays = 0;
  for (let k = startKey; k <= endKey; k = addDays(k, 1)) {
    calendarDays++;
    const r = isWorkDay(k, ctx, includeSaturday);
    if (r.work) {
      workDays++;
      const half = ctx.halfHolidays.get(k);
      if (half) halfDays.push({ date: k, reason: half });
    } else if (ctx.holidays.has(k) && ctx.workWeek.concat(includeSaturday ? [6] : []).includes(weekday(k))) {
      skippedHolidays.push({ date: k, reason: r.reason! });
    }
  }
  return { workDays, calendarDays, skippedHolidays, halfDays };
}

/** Başlangıç gününden itibaren N iş günü tamamlandığında stajın biteceği tarihi verir. */
export function addWorkDays(startKey: string, n: number, ctx: CalendarContext, includeSaturday = false): string | null {
  if (n <= 0) return null;
  let count = 0;
  let k = startKey;
  for (let guard = 0; guard < 800; guard++) {
    if (isWorkDay(k, ctx, includeSaturday).work) {
      count++;
      if (count === n) return k;
    }
    k = addDays(k, 1);
  }
  return null;
}

export function nextWorkDay(fromKeyStr: string, ctx: CalendarContext, includeSaturday = false): string {
  let k = fromKeyStr;
  for (let i = 0; i < 60 && !isWorkDay(k, ctx, includeSaturday).work; i++) k = addDays(k, 1);
  return k;
}

function overlaps(aStart: string, aEnd: string, bStart: string, bEnd: string) {
  return aStart <= bEnd && bStart <= aEnd;
}

export function validateInternshipDates(
  input: { start?: string | null; end?: string | null; includeSaturday?: boolean; requiredWorkDays?: number | null; today?: string },
  ctx: CalendarContext,
): { issues: DateIssue[]; workDays: number | null; expectedEnd: string | null } {
  const issues: DateIssue[] = [];
  const { start, end } = input;
  if (!start || !end) {
    issues.push({ code: "DATE_MISSING", level: "error", message: "Staj başlangıç ve bitiş tarihleri girilmelidir." });
    return { issues, workDays: null, expectedEnd: null };
  }
  if (end < start) {
    issues.push({ code: "DATE_ORDER", level: "error", message: "Staj bitiş tarihi başlangıç tarihinden önce olamaz." });
    return { issues, workDays: null, expectedEnd: null };
  }
  const sat = !!input.includeSaturday;
  const today = input.today ?? toKey(new Date());
  if (start < today) {
    issues.push({ code: "DATE_PAST", level: "warning", message: `Başlangıç tarihi (${formatTr(start)}) geçmiş bir tarih. Sigorta girişi geriye dönük yapılamayabilir.` });
  }
  const s = isWorkDay(start, ctx, sat);
  if (!s.work) issues.push({ code: "START_NON_WORKDAY", level: "error", message: `Başlangıç tarihi iş günü değil (${formatTr(start)}: ${s.reason}).` });
  const e = isWorkDay(end, ctx, sat);
  if (!e.work) issues.push({ code: "END_NON_WORKDAY", level: "warning", message: `Bitiş tarihi iş günü değil (${formatTr(end)}: ${e.reason}).` });

  const c = countWorkDays(start, end, ctx, sat);
  let expectedEnd: string | null = null;
  if (input.requiredWorkDays) {
    expectedEnd = addWorkDays(nextWorkDay(start, ctx, sat), input.requiredWorkDays, ctx, sat);
    if (c.workDays < input.requiredWorkDays) {
      issues.push({
        code: "TOO_SHORT",
        level: "error",
        message: `Seçilen aralık ${c.workDays} iş günü ediyor; bu staj türü için ${input.requiredWorkDays} iş günü gerekiyor.${expectedEnd ? ` Bu başlangıçla en erken bitiş: ${formatTr(expectedEnd)}.` : ""}`,
      });
    } else if (c.workDays > input.requiredWorkDays) {
      issues.push({
        code: "TOO_LONG",
        level: "warning",
        message: `Seçilen aralık ${c.workDays} iş günü ediyor; gerekli süre ${input.requiredWorkDays} iş günü.${expectedEnd ? ` Önerilen bitiş: ${formatTr(expectedEnd)}.` : ""}`,
      });
    }
  } else {
    issues.push({ code: "NO_DURATION_RULE", level: "info", message: "Bu staj türü için gerekli gün sayısı henüz tanımlanmadı; süre kontrolü yapılmadı." });
  }
  for (const h of c.skippedHolidays) {
    issues.push({ code: "HOLIDAY_IN_RANGE", level: "info", message: `${formatTr(h.date)} – ${h.reason} iş günü olarak sayılmadı.` });
  }
  for (const h of c.halfDays) {
    issues.push({ code: "HALF_DAY", level: "info", message: `${formatTr(h.date)} – ${h.reason} (yarım gün). Kurum kuralına göre değerlendirilmelidir; tam iş günü sayıldı.` });
  }
  for (const ex of ctx.exams) {
    if (overlaps(start, end, ex.start, ex.end)) {
      issues.push({ code: "EXAM_OVERLAP", level: "warning", message: `Staj tarihleri "${ex.title}" (${formatTr(ex.start)}–${formatTr(ex.end)}) ile çakışıyor.` });
    }
  }
  if (ctx.windows.length > 0) {
    const inside = ctx.windows.some((w) => start >= w.start && end <= w.end);
    if (!inside) {
      const list = ctx.windows.map((w) => `${w.title}: ${formatTr(w.start)}–${formatTr(w.end)}`).join("; ");
      issues.push({ code: "OUTSIDE_WINDOW", level: "warning", message: `Staj tarihleri tanımlı staj dönemlerinin dışında kalıyor (${list}).` });
    }
  }
  if (ctx.unverifiedCount > 0) {
    issues.push({ code: "UNVERIFIED_CALENDAR", level: "info", message: "Takvimde henüz yetkili tarafından doğrulanmamış kayıtlar var; sonuçlar ön bilgi niteliğindedir." });
  }
  return { issues, workDays: c.workDays, expectedEnd };
}
