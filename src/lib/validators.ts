/**
 * Biçimsel doğrulayıcılar. Bunlar yalnızca BİÇİM kontrolüdür; kimlik veya numaranın
 * gerçekten o kişiye ait olduğunu doğrulamaz (bunun için NVİ/MERNİS yetkisi gerekir).
 */

export function isValidTcKimlik(value: string): boolean {
  const s = value.replace(/\s/g, "");
  if (!/^[1-9]\d{10}$/.test(s)) return false;
  const d = s.split("").map(Number);
  const odd = d[0] + d[2] + d[4] + d[6] + d[8];
  const even = d[1] + d[3] + d[5] + d[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  if (d10 !== d[9]) return false;
  const d11 = d.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return d11 === d[10];
}

/** Türkiye telefon numarası: 05XX XXX XX XX, +90 5XX..., sabit hat 0XXX dahil. */
export function normalizePhone(value: string): string | null {
  let s = value.replace(/[\s()\-.]/g, "");
  if (s.startsWith("+90")) s = "0" + s.slice(3);
  else if (s.startsWith("90") && s.length === 12) s = "0" + s.slice(2);
  else if (s.length === 10 && /^[2-5]/.test(s)) s = "0" + s;
  if (!/^0[2-5]\d{9}$/.test(s)) return null;
  return s;
}

export function isValidPhone(value: string): boolean {
  return normalizePhone(value) !== null;
}

export function formatPhone(value: string): string {
  const n = normalizePhone(value);
  if (!n) return value;
  return `${n.slice(0, 4)} ${n.slice(4, 7)} ${n.slice(7, 9)} ${n.slice(9)}`;
}

export function isValidIban(value: string): boolean {
  const s = value.replace(/\s/g, "").toUpperCase();
  if (!/^TR\d{24}$/.test(s)) return false;
  const rearranged = s.slice(4) + s.slice(0, 4);
  const numeric = rearranged.replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  return rem === 1;
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim());
}

/** Türkçe metin karşılaştırmaları için normalize eder (küçük harf, aksan sadeleştirme). */
export function normalizeTr(text: string): string {
  return text
    .replace(/İ/g, "i")
    .replace(/I/g, "ı")
    .toLocaleLowerCase("tr-TR")
    .replace(/ç/g, "c")
    .replace(/ğ/g, "g")
    .replace(/ı/g, "i")
    .replace(/ö/g, "o")
    .replace(/ş/g, "s")
    .replace(/ü/g, "u")
    .replace(/â/g, "a")
    .replace(/î/g, "i")
    .replace(/û/g, "u");
}

/** Metin içindeki dd.mm.yyyy / dd/mm/yyyy tarihlerini YYYY-MM-DD olarak döndürür. */
export function findDates(text: string): string[] {
  const out: string[] = [];
  const re = /\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) continue;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCDate() !== d) continue;
    out.push(dt.toISOString().slice(0, 10));
  }
  return out;
}

export function parseTrDate(value: string): string | null {
  return findDates(value)[0] ?? null;
}
