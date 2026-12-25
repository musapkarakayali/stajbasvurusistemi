import { findDates, normalizeTr } from "../validators";
import { formatTr } from "../calendar/engine";

/**
 * Staj defteri için yerel (veri dışarı çıkmayan) özetleme ve bulgu motoru.
 * Bulgular değerlendiriciye YARDIMCI önerilerdir; sayfa onay/ret kararı komisyona aittir.
 * Kurumun kesin defter değerlendirme kriterleri paylaşıldığında burada kullanılan
 * eşikler kural olarak yapılandırılabilir.
 */
export type DiaryFinding = { code: string; level: "warning" | "info"; message: string };
export type PageAnalysis = { date: string | null; body: string; summary: string; findings: DiaryFinding[]; readability: "OK" | "LOW" | "UNREADABLE" };

const STOP = new Set(
  "ve ile bir bu da de icin olarak olan gibi daha cok en ama veya ki mi ne her gun yapilan yaptim yapildi hakkinda sonra once tarafindan uzerinde birlikte sorumlu sonunda isler isleri gunluk calisma calismalar ogrendim aldim oldum katildim verdim".split(" "),
);

export function analyzeDiaryPage(text: string, opts: { ocrUsed?: boolean; unreadable?: boolean } = {}): PageAnalysis {
  if (opts.unreadable || !text.trim()) {
    return { date: null, body: "", summary: "Sayfa okunamadı.", readability: "UNREADABLE", findings: [{ code: "UNREADABLE", level: "warning", message: "Sayfa metni okunamadı (tarama kalitesi düşük veya boş sayfa)." }] };
  }
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  const date = findDates(text)[0] ?? null;
  const idx = lines.findIndex((l) => /yap[ıi]lan (çal[ıi]şmalar|işler)/i.test(l));
  const bodyLines = (idx >= 0 ? lines.slice(idx + 1) : lines).filter((l) => !/^(sayfa \d+|sentetik|sorumlu muhendis paraf|ogrenci:|tarih:|gun:)/.test(normalizeTr(l)));
  const body = bodyLines.join(" ").replace(/\s+/g, " ").trim();
  const findings: DiaryFinding[] = [];
  if (!date) findings.push({ code: "NO_DATE", level: "warning", message: "Sayfada tarih bulunamadı." });
  if (body.length < 40) findings.push({ code: "EMPTY_DESCRIPTION", level: "warning", message: "Günlük çalışma açıklaması boş veya çok kısa." });
  else if (body.length < 120) findings.push({ code: "SHORT_DESCRIPTION", level: "info", message: "Çalışma açıklaması kısa; ayrıntı yetersiz olabilir." });
  if (opts.ocrUsed) findings.push({ code: "OCR", level: "info", message: "Metin OCR ile çıkarıldı; hatalı okunmuş kelimeler olabilir." });
  const sentences = body.split(/(?<=[.!?])\s+/).filter((s) => s.length > 15);
  let summary = sentences.slice(0, 2).join(" ");
  if (summary.length > 260) summary = summary.slice(0, 257) + "…";
  if (!summary) summary = "Çalışma açıklaması bulunamadı.";
  return { date, body, summary, findings, readability: opts.ocrUsed ? "LOW" : "OK" };
}

export function topKeywords(texts: string[], n = 8): string[] {
  const freq = new Map<string, { count: number; display: string }>();
  for (const t of texts) {
    for (const w of t.split(/[^A-Za-zÇĞİÖŞÜçğıöşü]+/)) {
      if (w.length < 5) continue;
      const k = normalizeTr(w);
      if (STOP.has(k)) continue;
      const e = freq.get(k) ?? { count: 0, display: w.toLocaleLowerCase("tr-TR") };
      e.count++;
      freq.set(k, e);
    }
  }
  return [...freq.values()].sort((a, b) => b.count - a.count).slice(0, n).map((e) => e.display);
}

export function diaryOverview(pages: { pageNo: number; analysis: PageAnalysis }[]) {
  const readable = pages.filter((p) => p.analysis.readability !== "UNREADABLE");
  const dates = readable.map((p) => p.analysis.date).filter(Boolean).sort() as string[];
  const flagged = pages.filter((p) => p.analysis.findings.some((f) => f.level === "warning"));
  const seen = new Map<string, number>();
  const dup: number[] = [];
  for (const p of readable) {
    const k = normalizeTr(p.analysis.body).replace(/\s+/g, " ");
    if (k.length > 60 && seen.has(k)) dup.push(p.pageNo);
    else seen.set(k, p.pageNo);
  }
  const kw = topKeywords(readable.map((p) => p.analysis.body));
  const parts = [
    `Defter ${pages.length} sayfa; ${readable.length} sayfa okunabilir.`,
    dates.length ? `Kayıtlar ${formatTr(dates[0])} – ${formatTr(dates[dates.length - 1])} tarihlerini kapsıyor (${new Set(dates).size} farklı gün).` : "Sayfalarda tarih bulunamadı.",
    kw.length ? `Öne çıkan konular: ${kw.join(", ")}.` : "",
    flagged.length
      ? `Dikkat gerektiren sayfalar: ${flagged.map((p) => `${p.pageNo} (${p.analysis.findings.filter((f) => f.level === "warning").map((f) => f.message.replace(/\.$/, "")).join("; ")})`).join(", ")}.`
      : "Otomatik incelemede dikkat gerektiren sayfa bulunmadı.",
    dup.length ? `Önceki sayfalarla aynı içeriğe sahip olabilecek sayfalar: ${dup.join(", ")}.` : "",
  ];
  return { text: parts.filter(Boolean).join(" "), duplicatePages: dup, keywords: kw };
}
