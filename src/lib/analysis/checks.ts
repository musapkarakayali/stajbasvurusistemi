/**
 * Yapılandırılabilir belge ön kontrol motoru.
 *
 * Her ValidationRule bir "checker" anahtarı ve JSON parametreleri taşır. Yeni kural eklemek
 * için yönetici panelinden mevcut bir checker'ı farklı parametrelerle kullanmak yeterlidir;
 * yeni bir kontrol türü gerekiyorsa bu dosyaya fonksiyon eklenir.
 *
 * Motor kesin idari karar VERMEZ: sonuçlar öğrenciye ve komisyona yol gösterir,
 * son karar yetkili kişiye aittir.
 */
import type { CheckResult } from "../constants";
import { buildContext, validateInternshipDates, type CalendarContext, formatTr } from "../calendar/engine";
import { isValidIban, isValidPhone, isValidTcKimlik, normalizeTr, parseTrDate } from "../validators";
import { fieldValue, regionInk, scanQuality, type ParsedPdf } from "./pdf-reader";
import { excelValue, type ParsedExcel } from "./excel-reader";
import type { Region } from "./templates";

export type RuleDef = {
  id?: string;
  code: string;
  name: string;
  checker: string;
  params: Record<string, unknown>;
  severity: string;
  studentMessage?: string | null;
};

export type ApplicationFacts = {
  fullName: string;
  studentNo: string;
  tcKimlikNo?: string | null;
  startDate?: string | null; // YYYY-MM-DD
  endDate?: string | null;
  includeSaturday?: boolean;
  requiredWorkDays?: number | null;
  companyName?: string | null;
  iban?: string | null;
};

export type CheckInput = {
  fileName: string;
  mimeType: string;
  pdf?: ParsedPdf | null;
  excel?: ParsedExcel | null;
  parseError?: string | null;
  unreadablePages?: number[];
  ocrPages?: number[];
  application: ApplicationFacts;
  formVersions: Record<string, { current: string; known: string[] }>;
  calendar?: CalendarContext;
  today?: string;
};

export type CheckOutcome = { result: CheckResult; message: string; page?: number; details?: Record<string, unknown> };

type Checker = (input: CheckInput, params: Record<string, unknown>) => CheckOutcome;

const P = (p: Record<string, unknown>, k: string) => p[k] as string;

function allLines(input: CheckInput): string[] {
  return input.pdf?.pages.flatMap((p) => p.lines) ?? [];
}

function docUnreadable(input: CheckInput) {
  return !!input.pdf && input.pdf.pages.every((p) => p.lines.length === 0);
}

function getField(input: CheckInput, label: string): string | null {
  return fieldValue(allLines(input), label);
}

const notPdf = (input: CheckInput): CheckOutcome | null =>
  input.pdf ? null : { result: "NOT_CHECKED", message: "Bu kontrol yalnızca PDF belgeler için çalışır." };

const unreadable = (input: CheckInput): CheckOutcome | null =>
  docUnreadable(input) ? { result: "UNREADABLE", message: "Belge metni okunamadığı için bu alan kontrol edilemedi." } : null;

function versionOf(input: CheckInput): string | null {
  for (const l of allLines(input)) {
    const m = l.match(/(?:Sürüm|Surum|Rev\.?|Revizyon)\s*:?\s*(\d{4}(?:\.\d+)?)/i);
    if (m) return m[1];
  }
  return null;
}

function inkCheck(input: CheckInput, region: Region) {
  const page = input.pdf?.pages[region.page - 1];
  if (!page) return { missingPage: true as const };
  return { missingPage: false as const, stats: regionInk(page, region) };
}

export const CHECKERS: Record<string, Checker> = {
  "file.format": (input) => {
    if (input.parseError) return { result: "FAILED", message: `Dosya açılamadı veya bozuk: ${input.parseError}` };
    if (input.pdf) return { result: "PASSED", message: `Geçerli PDF (${input.pdf.pageCount} sayfa).` };
    if (input.excel) return { result: "PASSED", message: "Geçerli Excel dosyası." };
    return { result: "PASSED", message: "Dosya biçimi kabul edildi." };
  },

  "pdf.pageCount": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const expected = Number(p.expectedPages ?? 1);
    const n = input.pdf!.pageCount;
    if (n === expected) return { result: "PASSED", message: `Beklenen sayfa sayısı (${expected}) mevcut.` };
    if (n < expected)
      return { result: "MISSING", message: `Belgede ${expected} sayfa olmalı, ${n} sayfa bulundu. Eksik veya kesilmiş sayfa olabilir.`, details: { expected, found: n } };
    return { result: "FAILED", message: `Belgede ${expected} sayfa olmalı, ${n} sayfa bulundu. Sayfa düzeni kaymış olabilir.`, details: { expected, found: n } };
  },

  "pdf.layout": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    if (docUnreadable(input)) return { result: "NOT_CHECKED", message: "Metin katmanı olmadığı için sayfa düzeni kontrol edilemedi." };
    const problems: string[] = [];
    let firstPage: number | undefined;
    const tol = 4;
    for (const pg of input.pdf!.pages) {
      const isA4 = Math.abs(pg.width - 595.28) < tol && Math.abs(pg.height - 841.89) < tol;
      if (p.pageSize === "A4" && !isA4) {
        problems.push(`Sayfa ${pg.pageNo} A4 değil (${Math.round(pg.width)}×${Math.round(pg.height)} pt)`);
        firstPage ??= pg.pageNo;
      }
      if (pg.lines.length > 0 && p.footer !== false) {
        const footer = pg.lines.map((l) => l.match(/Sayfa\s+(\d+)\s*\/\s*(\d+)/)).find(Boolean);
        if (!footer) {
          problems.push(`Sayfa ${pg.pageNo} alt bilgisi bulunamadı`);
          firstPage ??= pg.pageNo;
        } else if (Number(footer[2]) !== Number(p.expectedPages ?? footer[2])) {
          problems.push(`Sayfa ${pg.pageNo} "${footer[0]}" diyor; şablon ${p.expectedPages} sayfalık`);
          firstPage ??= pg.pageNo;
        }
      }
    }
    if (problems.length === 0) return { result: "PASSED", message: "Sayfa boyutu ve düzeni şablonla uyumlu." };
    return {
      result: "FAILED",
      message: `Sayfa düzeni bozulmuş görünüyor (${problems.slice(0, 3).join("; ")}). Belge LibreOffice veya farklı bir ofis programında açılıp kaydedilmiş olabilir; PDF'i güncel şablondan yeniden oluşturunuz.`,
      page: firstPage,
      details: { problems },
    };
  },

  "pdf.readability": (input) => {
    const np = notPdf(input);
    if (np) return np;
    const empty = input.pdf?.pages.filter((p) => p.lines.length === 0).map((p) => p.pageNo) ?? [];
    const bad = Array.from(new Set([...(input.unreadablePages ?? []), ...empty])).sort((a, b) => a - b);
    const ocr = input.ocrPages ?? [];
    if (bad.length)
      return { result: "UNREADABLE", message: `Şu sayfalar okunamadı: ${bad.join(", ")}. Daha net bir tarama yükleyiniz.`, page: bad[0], details: { pages: bad } };
    if (ocr.length) return { result: "PASSED", message: `Taranmış sayfalar OCR ile okundu (sayfa ${ocr.join(", ")}).` };
    return { result: "PASSED", message: "Belge metni okunabilir durumda." };
  },

  "pdf.scanQuality": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const min = Number(p.minContrast ?? 35);
    for (const pg of input.pdf!.pages) {
      const q = scanQuality(pg);
      if (q && q.contrast < min)
        return {
          result: "UNREADABLE",
          message: `Sayfa ${pg.pageNo} tarama kalitesi düşük (kontrast ${q.contrast.toFixed(0)}, en az ${min} beklenir). Belgeyi daha aydınlık ve net biçimde yeniden tarayınız.`,
          page: pg.pageNo,
          details: q,
        };
    }
    const scanned = input.pdf!.pages.some((pg) => scanQuality(pg));
    return { result: "PASSED", message: scanned ? "Tarama kalitesi yeterli." : "Dijital olarak oluşturulmuş belge (tarama değil)." };
  },

  "form.version": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const u = unreadable(input);
    if (u) return u;
    const code = P(p, "formCode");
    const fv = input.formVersions[code];
    const v = versionOf(input);
    if (!v) return { result: "MANUAL_REVIEW", message: "Form sürüm bilgisi bulunamadı. Belgenin portaldaki güncel şablondan doldurulduğundan emin olunuz." };
    if (!fv) return { result: "NOT_CHECKED", message: `"${code}" kodlu form için portalda güncel sürüm tanımlı değil.` };
    if (v === fv.current) return { result: "PASSED", message: `Güncel form sürümü kullanılmış (${v}).` };
    return {
      result: "FAILED",
      message: `Eski form sürümü kullanılmış (belgede ${v}, güncel sürüm ${fv.current}). Lütfen portaldaki güncel formu indirip yeniden doldurunuz.`,
      details: { found: v, current: fv.current },
    };
  },

  "form.age": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const u = unreadable(input);
    if (u) return u;
    const v = versionOf(input);
    if (!v) return { result: "NOT_CHECKED", message: "Sürüm bilgisi olmadığından şablon yaşı belirlenemedi." };
    const year = Number(v.slice(0, 4));
    const nowYear = Number((input.today ?? new Date().toISOString()).slice(0, 4));
    const max = Number(p.maxAgeYears ?? 4);
    if (nowYear - year >= max)
      return { result: "FAILED", message: `Belge yaklaşık ${nowYear - year} yıl önceki eski bir şablonla hazırlanmış (${v}). Bu şablon artık kullanılmamaktadır.`, details: { year } };
    return { result: "PASSED", message: "Şablon yaşı uygun." };
  },

  "fields.required": (input, p) => {
    if (input.excel) {
      const row = input.excel.rows[0];
      if (!row) return { result: "MISSING", message: "Excel dosyasında öğrenci satırı bulunamadı." };
      const missing = ((p.labels as string[]) ?? []).filter((l) => !excelValue(row, l));
      return missing.length
        ? { result: "MISSING", message: `Excel'de boş bırakılmış alanlar: ${missing.join(", ")}.`, details: { missing } }
        : { result: "PASSED", message: "Zorunlu Excel alanları dolu." };
    }
    const np = notPdf(input);
    if (np) return np;
    const u = unreadable(input);
    if (u) return u;
    const labels = (p.labels as string[]) ?? [];
    const missing = labels.filter((l) => !getField(input, l));
    if (missing.length === 0) return { result: "PASSED", message: "Tüm zorunlu alanlar doldurulmuş." };
    return { result: "MISSING", message: `Belgede boş veya bulunamayan alanlar: ${missing.join(", ")}.`, details: { missing } };
  },

  "field.tc": (input, p) => {
    const value = input.excel ? excelValue(input.excel.rows[0] ?? {}, P(p, "label")) : getField(input, P(p, "label"));
    if (!input.excel) {
      const u = unreadable(input);
      if (u) return u;
    }
    if (!value) return { result: "MISSING", message: "T.C. kimlik numarası bulunamadı." };
    if (!isValidTcKimlik(value)) return { result: "FAILED", message: `T.C. kimlik numarası biçimsel olarak geçersiz (${value.slice(0, 3)}…). 11 hane ve kontrol basamakları doğru olmalıdır.` };
    if (input.application.tcKimlikNo && value.replace(/\s/g, "") !== input.application.tcKimlikNo)
      return { result: "FAILED", message: "Belgedeki T.C. kimlik numarası profilinizdeki numarayla uyuşmuyor." };
    return { result: "PASSED", message: "T.C. kimlik numarası biçimsel olarak geçerli (gerçek kişi doğrulaması yapılmaz)." };
  },

  "field.phone": (input, p) => {
    if (!input.excel) {
      const u = unreadable(input);
      if (u) return u;
    }
    const labels = (p.labels as string[]) ?? [];
    const bad: string[] = [];
    const empty: string[] = [];
    for (const l of labels) {
      const v = input.excel ? excelValue(input.excel.rows[0] ?? {}, l) : getField(input, l);
      if (!v) empty.push(l);
      else if (!isValidPhone(v)) bad.push(`${l}: "${v}"`);
    }
    if (bad.length) return { result: "FAILED", message: `Telefon numarası biçimi hatalı (${bad.join("; ")}). Örnek: 0532 123 45 67.`, details: { bad } };
    if (empty.length) return { result: "MISSING", message: `Telefon alanı boş: ${empty.join(", ")}.` };
    return { result: "PASSED", message: "Telefon numaraları biçimsel olarak doğru." };
  },

  "field.iban": (input, p) => {
    const u = unreadable(input);
    if (u) return u;
    const v = getField(input, P(p, "label"));
    if (!v) return { result: "MISSING", message: "IBAN bilgisi bulunamadı." };
    if (!isValidIban(v)) return { result: "FAILED", message: "IBAN biçimsel olarak geçersiz (TR ile başlamalı, 26 karakter ve kontrol basamağı doğru olmalı)." };
    return { result: "PASSED", message: "IBAN biçimsel olarak geçerli." };
  },

  "dates.valid": (input, p) => {
    const u = unreadable(input);
    if (u) return u;
    const s = getField(input, P(p, "startLabel"));
    const e = getField(input, P(p, "endLabel"));
    if (!s || !e) return { result: "MISSING", message: "Staj başlangıç veya bitiş tarihi belgede bulunamadı." };
    const sk = parseTrDate(s);
    const ek = parseTrDate(e);
    if (!sk || !ek) return { result: "FAILED", message: `Tarih biçimi anlaşılamadı ("${s}" / "${e}"). GG.AA.YYYY biçiminde yazınız.` };
    if (ek < sk) return { result: "FAILED", message: `Bitiş tarihi (${formatTr(ek)}) başlangıç tarihinden (${formatTr(sk)}) önce.` };
    return { result: "PASSED", message: `Tarihler geçerli (${formatTr(sk)} – ${formatTr(ek)}).`, details: { start: sk, end: ek } };
  },

  "dates.matchApplication": (input, p) => {
    const a = input.application;
    let s: string | null | undefined;
    let e: string | null | undefined;
    if (input.excel) {
      const row = input.excel.rows[0] ?? {};
      s = parseTrDate(excelValue(row, "Staj Başlangıç") ?? "") ?? excelValue(row, "Staj Başlangıç")?.slice(0, 10);
      e = parseTrDate(excelValue(row, "Staj Bitiş") ?? "") ?? excelValue(row, "Staj Bitiş")?.slice(0, 10);
    } else {
      const u = unreadable(input);
      if (u) return u;
      s = parseTrDate(getField(input, P(p, "startLabel")) ?? "");
      e = parseTrDate(getField(input, P(p, "endLabel")) ?? "");
    }
    if (!a.startDate || !a.endDate) return { result: "NOT_CHECKED", message: "Başvuru formunda tarih girilmediği için karşılaştırma yapılamadı." };
    if (!s || !e) return { result: "MISSING", message: "Belgede karşılaştırılacak tarih bulunamadı." };
    if (s !== a.startDate || e !== a.endDate)
      return {
        result: "FAILED",
        message: `Belgedeki tarihler (${formatTr(s)} – ${formatTr(e)}) başvuruda girilen tarihlerle (${formatTr(a.startDate)} – ${formatTr(a.endDate)}) uyuşmuyor.`,
      };
    const ctx = input.calendar ?? buildContext([]);
    const v = validateInternshipDates({ start: s, end: e, includeSaturday: a.includeSaturday, requiredWorkDays: a.requiredWorkDays, today: input.today }, ctx);
    const errors = v.issues.filter((i) => i.level === "error");
    if (errors.length) return { result: "FAILED", message: errors.map((x) => x.message).join(" "), details: { issues: v.issues, workDays: v.workDays } };
    return { result: "PASSED", message: `Tarihler başvuruyla uyumlu; ${v.workDays} iş günü hesaplandı.`, details: { issues: v.issues, workDays: v.workDays } };
  },

  "identity.match": (input, p) => {
    const a = input.application;
    let name: string | null | undefined;
    let no: string | null | undefined;
    if (input.excel) {
      const row = input.excel.rows[0] ?? {};
      name = excelValue(row, "Adı Soyadı");
      no = excelValue(row, "Öğrenci Numarası");
    } else {
      const u = unreadable(input);
      if (u) return u;
      name = getField(input, P(p, "nameLabel"));
      no = getField(input, P(p, "noLabel"));
    }
    if (!name || !no) return { result: "MISSING", message: "Belgede öğrenci adı veya numarası bulunamadı." };
    const issues: string[] = [];
    if (normalizeTr(name).replace(/\s+/g, " ") !== normalizeTr(a.fullName).replace(/\s+/g, " ")) issues.push(`ad soyad ("${name}")`);
    if (no.replace(/\s/g, "") !== a.studentNo) issues.push(`öğrenci numarası ("${no}")`);
    if (issues.length) return { result: "FAILED", message: `Belgedeki ${issues.join(" ve ")} profil bilgilerinizle uyuşmuyor.` };
    return { result: "PASSED", message: "Öğrenci bilgileri profil ile tutarlı." };
  },

  "region.signature": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const region = p.region as Region;
    const r = inkCheck(input, region);
    if (r.missingPage) return { result: "MISSING", message: `${region.label} için gereken ${region.page}. sayfa belgede yok.`, page: region.page };
    const min = Number(p.minInk ?? 0.004);
    const s = r.stats;
    if (s.darkRatio >= min) return { result: "PASSED", message: `${region.label} tespit edildi.`, page: region.page, details: s };
    if (s.faintRatio >= min)
      return {
        result: "MANUAL_REVIEW",
        message: `${region.label} alanında silik bir iz var ancak imza net olarak algılanamadı. İmza belgede mevcutsa "Yine de Gönder" ile komisyon incelemesi isteyebilirsiniz.`,
        page: region.page,
        details: s,
      };
    return { result: "FAILED", message: `${region.label} bulunamadı. Islak imzanın ilgili alanda olduğundan emin olunuz.`, page: region.page, details: s };
  },

  "region.stamp": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const region = p.region as Region;
    const r = inkCheck(input, region);
    if (r.missingPage) return { result: "MISSING", message: `${region.label} için gereken ${region.page}. sayfa belgede yok.`, page: region.page };
    const s = r.stats;
    if (s.darkRatio + s.faintRatio >= Number(p.minInk ?? 0.01)) return { result: "PASSED", message: `${region.label} alanında kaşe izi bulundu.`, page: region.page, details: s };
    return { result: "FAILED", message: `${region.label} bulunamadı.`, page: region.page, details: s };
  },

  "region.stampLegible": (input, p) => {
    const np = notPdf(input);
    if (np) return np;
    const region = p.region as Region;
    const r = inkCheck(input, region);
    if (r.missingPage) return { result: "NOT_CHECKED", message: "Kaşe sayfası olmadığından okunabilirlik kontrol edilemedi.", page: region.page };
    const s = r.stats;
    if (s.darkRatio + s.faintRatio < 0.01) return { result: "NOT_CHECKED", message: "Kaşe bulunamadığı için okunabilirlik değerlendirilmedi.", page: region.page };
    if (s.darkRatio >= Number(p.minDark ?? 0.02)) return { result: "PASSED", message: "Kaşe okunabilir netlikte.", page: region.page, details: s };
    return { result: "UNREADABLE", message: `${region.label} silik veya okunaksız.`, page: region.page, details: s };
  },

  "excel.headers": (input, p) => {
    if (!input.excel) return { result: "NOT_CHECKED", message: "Bu kontrol yalnızca Excel dosyaları için çalışır." };
    const req = (p.requiredHeaders as string[]) ?? [];
    const norm = (s: string) => normalizeTr(s).replace(/\s+/g, " ").trim();
    const missing = req.filter((h) => !input.excel!.headers.some((x) => x.includes(norm(h))));
    if (missing.length)
      return { result: "FAILED", message: `Excel güncel şablonla uyumlu değil; eksik sütunlar: ${missing.join(", ")}. Portaldaki güncel şablonu kullanınız.`, details: { missing } };
    return { result: "PASSED", message: "Excel sütunları güncel şablonla uyumlu." };
  },
};

export function runRule(rule: RuleDef, input: CheckInput): CheckOutcome {
  const fn = CHECKERS[rule.checker];
  if (!fn) return { result: "NOT_CHECKED", message: `Tanımsız kontrol türü: ${rule.checker}` };
  try {
    const out = fn(input, rule.params);
    if (out.result !== "PASSED" && out.result !== "NOT_CHECKED" && rule.studentMessage) {
      out.message = rule.studentMessage.replace("{{detay}}", out.message);
    }
    return out;
  } catch (e) {
    return { result: "NOT_CHECKED", message: `Kontrol çalıştırılamadı: ${(e as Error).message}` };
  }
}

export function summarize(outcomes: { result: string; severity: string }[]): "PASSED" | "ISSUES" {
  return outcomes.some((o) => o.result !== "PASSED" && o.result !== "NOT_CHECKED" && o.severity !== "INFO") ? "ISSUES" : "PASSED";
}
