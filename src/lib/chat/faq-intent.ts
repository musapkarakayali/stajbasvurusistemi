import { normalizeTr } from "../validators";

// Konu eşleştirmesi yalnızca kaynak seçer. Metin ve yayın yetkisi veritabanındadır.
export function faqIntent(question: string) {
  const q = normalizeTr(question).replace(/[^a-z0-9]+/g, " ");
  if (/\d+[ ./-]\d+[ ./-]\d+/.test(q)) return;
  const seal = /\b(muhur|kase)/.test(q);
  const envelope = /\b(zarf|sicil)/.test(q);
  if (envelope && /\bimza/.test(q) && /\b(yeter|sadece|yalniz|tek basina)/.test(q)) return "zarf";
  if (envelope && seal && /\b(kim|kime|isyeri|firma|ogrenci isleri|sirket|ben\b)/.test(q)) return "muhur";
  if (/\b(logo|filigran|watermark)/.test(q) && /\b(tara|uygulama|camscan|scan|pdf|belge|evrak)/.test(q)
    && !/\b(firma|universite|sirket)/.test(q)) return "logo";
  const photo = /\b(foto(?!kop)|resmi\b|resim|kamera)/.test(q) || (/\b(telefon|mobil)/.test(q) && /\bcek/.test(q));
  if (photo && /\b(tara|belge|evrak|form|defter|pdf|yukle|telefonla)/.test(q)
    && !/\b(vesikalik|profil|boyut|mb\b|kimlik|kac|sil|degistir)/.test(q)) return "fotograf";
  if (/\berasmus/.test(q) && /\bstaj/.test(q) && /\b(sayil|saydir|sayar|gecer|yerine|muaf|denk|kabul edil)/.test(q)
    && !/\b(hibe|burs|ucret|sigorta|vize|pasaport|kac|son tarih|konaklama|maas|basvuru tarihi)/.test(q)) return "erasmus";
  if (/\bhafta/.test(q) && /\b(iki|2)\b/.test(q) && /\bgun/.test(q) && /\bstaj/.test(q) && /\b(donem|ders|bos|yeter)/.test(q)) return "hafta";
}
