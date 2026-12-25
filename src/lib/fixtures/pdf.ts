import fs from "node:fs";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { APPLICATION_FORM, FEE_FORM, A4, type Region } from "../analysis/templates";
import { signaturePng, stampPng, unreadableScanPng } from "./images";

/**
 * SENTETİK test belgeleri üretir. Üretilen her belgede "SENTETİK TEST BELGESİDİR" ibaresi bulunur.
 * Kişi, firma ve kimlik bilgileri tamamen hayalidir.
 */

const FONT_DIR = path.join(process.cwd(), "node_modules/dejavu-fonts-ttf/ttf");

async function newDoc() {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, "DejaVuSans.ttf")), { subset: true });
  const bold = await doc.embedFont(fs.readFileSync(path.join(FONT_DIR, "DejaVuSans-Bold.ttf")), { subset: true });
  doc.setProducer("Akilli Staj Sistemi - Sentetik Veri Ureticisi");
  return { doc, regular, bold };
}

const gray = rgb(0.45, 0.45, 0.5);
const dark = rgb(0.1, 0.12, 0.18);

function header(page: PDFPage, f: { regular: PDFFont; bold: PDFFont }, title: string, formCode: string, version: string, pageNo: number, total: number, oldLayout = false) {
  const { width, height } = page.getSize();
  page.drawText("T.C. ÖRNEK ÜNİVERSİTESİ", { x: 60, y: height - 60, size: 11, font: f.bold, color: dark });
  page.drawText("SU ÜRÜNLERİ FAKÜLTESİ DEKANLIĞI", { x: 60, y: height - 76, size: 10, font: f.regular, color: dark });
  page.drawText(title, { x: 60, y: height - 108, size: oldLayout ? 13 : 12, font: f.bold, color: dark });
  if (!oldLayout) page.drawText(`Form Kodu: ${formCode}    Sürüm: ${version}`, { x: 60, y: height - 124, size: 8.5, font: f.regular, color: gray });
  page.drawText("SENTETİK TEST BELGESİDİR – GERÇEK KİŞİ VEYA FİRMA BİLGİSİ İÇERMEZ", { x: 60, y: 30, size: 7, font: f.regular, color: rgb(0.8, 0.2, 0.2) });
  if (oldLayout) page.drawText(`Form No: ${formCode}  Rev. ${version}`, { x: 60, y: 44, size: 8, font: f.regular, color: gray });
  page.drawText(`Sayfa ${pageNo}/${total}`, { x: width - 110, y: 30, size: 8, font: f.regular, color: gray });
}

function fieldRows(page: PDFPage, f: { regular: PDFFont; bold: PDFFont }, rows: [string, string][], startY: number, gap = 24) {
  let y = startY;
  for (const [label, value] of rows) {
    page.drawText(`${label}:`, { x: 60, y, size: 10, font: f.bold, color: dark });
    if (value) page.drawText(value, { x: 230, y, size: 10, font: f.regular, color: dark });
    page.drawLine({ start: { x: 228, y: y - 4 }, end: { x: 535, y: y - 4 }, thickness: 0.4, color: rgb(0.75, 0.75, 0.8) });
    y -= gap;
  }
  return y;
}

function box(page: PDFPage, r: Region, f: PDFFont) {
  page.drawRectangle({ x: r.x, y: r.y, width: r.w, height: r.h, borderColor: rgb(0.7, 0.72, 0.78), borderWidth: 0.6 });
  page.drawText(r.label, { x: r.x + 4, y: r.y + r.h + 4, size: 8, font: f, color: gray });
}

async function placeImage(doc: PDFDocument, page: PDFPage, png: Buffer, r: Region, pad = 8) {
  const img = await doc.embedPng(png);
  const scale = Math.min((r.w - pad * 2) / img.width, (r.h - pad * 2) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, width: w, height: h });
}

export type Person = {
  fullName: string;
  studentNo: string;
  tcKimlikNo: string;
  phone: string;
  email: string;
  department: string;
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  startDate: string; // dd.mm.yyyy
  endDate: string;
  workDays: string;
  saturday: "Dahil" | "Değil";
  supervisor: string;
  supervisorTitle: string;
};

export type AppFormOptions = {
  person: Person;
  version?: string;
  oldLayout?: boolean;
  studentSignature?: "ok" | "faint" | "none";
  companySignature?: "ok" | "faint" | "none";
  stamp?: "ok" | "faint" | "none";
  brokenLayout?: boolean; // LibreOffice vb. kaynaklı bozulma simülasyonu
  onlyFirstPage?: boolean;
  blank?: boolean;
};

export async function buildApplicationForm(o: AppFormOptions): Promise<Buffer> {
  const { doc, regular, bold } = await newDoc();
  const f = { regular, bold };
  const p = o.person;
  const ver = o.version ?? APPLICATION_FORM.currentVersion;
  const L = APPLICATION_FORM.fields;
  const total = o.brokenLayout ? 3 : 2;
  const size: [number, number] = o.brokenLayout ? [612, 792] : [A4.width, A4.height]; // Letter boyutu
  const v = (s: string) => (o.blank ? "" : s);

  const p1 = doc.addPage(size);
  header(p1, f, o.oldLayout ? "STAJ BAŞVURU FORMU" : APPLICATION_FORM.title, APPLICATION_FORM.formCode, ver, 1, total, o.oldLayout);
  p1.drawText("A. ÖĞRENCİ BİLGİLERİ", { x: 60, y: 680, size: 10.5, font: bold, color: rgb(0.1, 0.3, 0.6) });
  let y = fieldRows(
    p1,
    f,
    [
      [L.fullName, v(p.fullName)],
      [L.studentNo, v(p.studentNo)],
      [L.tcKimlikNo, v(p.tcKimlikNo)],
      [L.phone, v(p.phone)],
      [L.email, v(p.email)],
      [L.department, v(p.department)],
    ],
    655,
  );
  p1.drawText("B. STAJ BİLGİLERİ", { x: 60, y: y - 6, size: 10.5, font: bold, color: rgb(0.1, 0.3, 0.6) });
  const rowsB: [string, string][] = [
    [L.companyName, v(p.companyName)],
    [L.companyAddress, v(p.companyAddress)],
    [L.companyPhone, v(p.companyPhone)],
    [L.startDate, v(p.startDate)],
    [L.endDate, v(p.endDate)],
    [L.workDays, v(p.workDays)],
    [L.saturday, v(p.saturday)],
  ];
  if (o.brokenLayout) {
    // Sayfa taşması: alanların bir kısmı bir sonraki sayfaya kaymış
    y = fieldRows(p1, f, rowsB.slice(0, 2), y - 30);
  } else {
    y = fieldRows(p1, f, rowsB, y - 30);
  }
  p1.drawText("Yukarıdaki bilgilerin doğruluğunu beyan ederim.", { x: 60, y: 200, size: 9, font: regular, color: dark });
  const rs = APPLICATION_FORM.regions.studentSignature;
  box(p1, rs, regular);
  const sig = o.studentSignature ?? "ok";
  if (sig !== "none" && !o.blank) await placeImage(doc, p1, signaturePng({ faint: sig === "faint", seed: 5 }), rs);

  let p2 = doc.addPage(size);
  if (o.brokenLayout) {
    header(p2, f, "", APPLICATION_FORM.formCode, ver, 2, total, o.oldLayout);
    fieldRows(p2, f, rowsB.slice(2), 700);
    p2 = doc.addPage(size);
    header(p2, f, "", APPLICATION_FORM.formCode, ver, 3, total, o.oldLayout);
  } else {
    header(p2, f, "C. İŞYERİ KABUL VE ONAY BÖLÜMÜ", APPLICATION_FORM.formCode, ver, 2, total, o.oldLayout);
  }
  p2.drawText("Yukarıda bilgileri bulunan öğrencinin işletmemizde staj yapması uygundur.", { x: 60, y: 680, size: 10, font: regular, color: dark });
  fieldRows(p2, f, [[L.supervisor, v(p.supervisor)], [L.supervisorTitle, v(p.supervisorTitle)], ["Onay Tarihi", v("02.06.2027")]], 640);
  const rcs = APPLICATION_FORM.regions.companySignature;
  const rst = APPLICATION_FORM.regions.companyStamp;
  box(p2, rcs, regular);
  box(p2, rst, regular);
  const cs = o.companySignature ?? "ok";
  if (cs !== "none" && !o.blank) await placeImage(doc, p2, signaturePng({ faint: cs === "faint", seed: 19 }), rcs);
  const st = o.stamp ?? "ok";
  if (st !== "none" && !o.blank) await placeImage(doc, p2, stampPng({ faint: st === "faint" }), rst, 4);

  if (o.onlyFirstPage) doc.removePage(1);
  return Buffer.from(await doc.save());
}

export async function buildFeeForm(o: { person: Person; taxNumber: string; taxOffice: string; employeeCount: string; bankName: string; iban: string; wage: string; blank?: boolean; stamp?: "ok" | "faint" | "none" }) {
  const { doc, regular, bold } = await newDoc();
  const f = { regular, bold };
  const L = FEE_FORM.fields;
  const v = (s: string) => (o.blank ? "" : s);
  const p1 = doc.addPage([A4.width, A4.height]);
  header(p1, f, FEE_FORM.title, FEE_FORM.formCode, FEE_FORM.currentVersion, 1, 1);
  fieldRows(
    p1,
    f,
    [
      [L.fullName, v(o.person.fullName)],
      [L.studentNo, v(o.person.studentNo)],
      [L.companyName, v(o.person.companyName)],
      [L.taxNumber, v(o.taxNumber)],
      [L.taxOffice, v(o.taxOffice)],
      [L.employeeCount, v(o.employeeCount)],
      [L.bankName, v(o.bankName)],
      [L.iban, v(o.iban)],
      [L.wage, v(o.wage)],
    ],
    670,
  );
  box(p1, FEE_FORM.regions.companySignature, regular);
  box(p1, FEE_FORM.regions.companyStamp, regular);
  if (!o.blank) {
    await placeImage(doc, p1, signaturePng({ seed: 23 }), FEE_FORM.regions.companySignature);
    if ((o.stamp ?? "ok") !== "none") await placeImage(doc, p1, stampPng({ faint: o.stamp === "faint" }), FEE_FORM.regions.companyStamp, 4);
  }
  return Buffer.from(await doc.save());
}

export async function buildUnreadableScan(pages = 2): Promise<Buffer> {
  const doc = await PDFDocument.create();
  for (let i = 0; i < pages; i++) {
    const page = doc.addPage([A4.width, A4.height]);
    const img = await doc.embedPng(unreadableScanPng(11 + i));
    page.drawImage(img, { x: 0, y: 0, width: A4.width, height: A4.height });
  }
  return Buffer.from(await doc.save());
}

const ACTIVITIES = [
  "Kuluçkahanede yumurta sayımı ve inkübasyon sıcaklık kontrollerine katıldım.",
  "Havuzlarda çözünmüş oksijen, pH ve sıcaklık ölçümleri yaptım; değerleri kayıt formuna işledim.",
  "Yem hazırlama ünitesinde günlük yem rasyonlarının tartımına yardımcı oldum.",
  "Ağ kafeslerde balık sağlığı gözlemi yapıldı; hastalık belirtileri hakkında bilgi aldım.",
  "Laboratuvarda mikroskopla plankton örneklerini inceledim ve tür tespiti çalıştım.",
  "Hasat sonrası soğuk zincir ve ürün işleme hattında hijyen kurallarını öğrendim.",
  "İşletmenin su kalitesi izleme raporlarının hazırlanmasına destek verdim.",
  "Yavru balıkların boy-ağırlık ölçümlerini yaparak büyüme tablosunu güncelledim.",
  "İş sağlığı ve güvenliği eğitimine katıldım; acil durum prosedürlerini inceledim.",
  "Filtrasyon ve devirdaim sistemlerinin bakımına teknik personelle birlikte katıldım.",
];

export async function buildDiary(o: { person: Person; pages?: number; startKey: string; unreadablePages?: number[]; emptyPages?: number[]; seed?: number }) {
  const { doc, regular, bold } = await newDoc();
  const total = o.pages ?? 20;
  let day = new Date(`${o.startKey}T00:00:00Z`);
  for (let i = 1; i <= total; i++) {
    while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day = new Date(day.getTime() + 86400000);
    const page = doc.addPage([A4.width, A4.height]);
    if (o.unreadablePages?.includes(i)) {
      const img = await doc.embedPng(unreadableScanPng(100 + i));
      page.drawImage(img, { x: 0, y: 0, width: A4.width, height: A4.height });
      day = new Date(day.getTime() + 86400000);
      continue;
    }
    const d = day.toISOString().slice(0, 10).split("-").reverse().join(".");
    page.drawText("STAJ DEFTERİ – GÜNLÜK ÇALIŞMA RAPORU", { x: 60, y: 780, size: 12, font: bold, color: dark });
    page.drawText(`Öğrenci: ${o.person.fullName} (${o.person.studentNo})     Firma: ${o.person.companyName}`, { x: 60, y: 760, size: 8.5, font: regular, color: gray });
    page.drawText(`Tarih: ${d}`, { x: 60, y: 730, size: 10.5, font: bold, color: dark });
    page.drawText(`Gün: ${i}`, { x: 460, y: 730, size: 10.5, font: bold, color: dark });
    page.drawText("Yapılan Çalışmalar:", { x: 60, y: 700, size: 10.5, font: bold, color: dark });
    if (!o.emptyPages?.includes(i)) {
      const a = ACTIVITIES[(i + (o.seed ?? 0)) % ACTIVITIES.length];
      const b = ACTIVITIES[(i * 3 + 1 + (o.seed ?? 0)) % ACTIVITIES.length];
      let y = 680;
      const temp = (17 + ((i * 7) % 9) * 0.4).toFixed(1);
      const o2 = (6.2 + ((i * 3) % 7) * 0.3).toFixed(1);
      for (const line of [a, b, `Günün ölçümleri: su sıcaklığı ${temp} °C, çözünmüş oksijen ${o2} mg/L.`]) {
        page.drawText(line, { x: 60, y, size: 10, font: regular, color: dark, maxWidth: 470 });
        y -= 34;
      }
    }
    page.drawText("Sorumlu Mühendis Paraf:", { x: 330, y: 120, size: 9, font: regular, color: gray });
    page.drawText("SENTETİK TEST BELGESİDİR", { x: 60, y: 30, size: 7, font: regular, color: rgb(0.8, 0.2, 0.2) });
    page.drawText(`Sayfa ${i}/${total}`, { x: 485, y: 30, size: 8, font: regular, color: gray });
    day = new Date(day.getTime() + 86400000);
  }
  return Buffer.from(await doc.save());
}

export async function buildDiaryPage(o: { person: Person; pageNo: number; dateKey: string; text: string }) {
  const { doc, regular, bold } = await newDoc();
  const page = doc.addPage([A4.width, A4.height]);
  page.drawText("STAJ DEFTERİ – GÜNLÜK ÇALIŞMA RAPORU (DÜZELTİLMİŞ)", { x: 60, y: 780, size: 12, font: bold, color: dark });
  page.drawText(`Öğrenci: ${o.person.fullName} (${o.person.studentNo})`, { x: 60, y: 760, size: 8.5, font: regular, color: gray });
  page.drawText(`Tarih: ${o.dateKey.split("-").reverse().join(".")}`, { x: 60, y: 730, size: 10.5, font: bold, color: dark });
  page.drawText("Yapılan Çalışmalar:", { x: 60, y: 700, size: 10.5, font: bold, color: dark });
  page.drawText(o.text, { x: 60, y: 680, size: 10, font: regular, color: dark, maxWidth: 470, lineHeight: 16 });
  page.drawText("SENTETİK TEST BELGESİDİR", { x: 60, y: 30, size: 7, font: regular, color: rgb(0.8, 0.2, 0.2) });
  return Buffer.from(await doc.save());
}

export async function buildSicilFisi(o: { person: Person; unreadable?: boolean }) {
  if (o.unreadable) return buildUnreadableScan(1);
  const { doc, regular, bold } = await newDoc();
  const f = { regular, bold };
  const page = doc.addPage([A4.width, A4.height]);
  page.drawText("-GİZLİ-", { x: 270, y: 800, size: 10, font: bold, color: rgb(0.7, 0.1, 0.1) });
  page.drawText("T.C. ÖRNEK ÜNİVERSİTESİ – SU ÜRÜNLERİ FAKÜLTESİ", { x: 60, y: 770, size: 11, font: bold, color: dark });
  page.drawText("STAJ SİCİL FİŞİ", { x: 60, y: 750, size: 13, font: bold, color: dark });
  fieldRows(
    page,
    f,
    [
      ["Adı-Soyadı", o.person.fullName],
      ["Öğrenci No", o.person.studentNo],
      ["İşletme Adı", o.person.companyName],
      ["Staj Konusu", "Su ürünleri yetiştiriciliği"],
      ["Staj Tarihleri", `${o.person.startDate} – ${o.person.endDate}`],
    ],
    715,
  );
  page.drawText("AMİRİN DEĞERLENDİRMESİ  A(4) B(3) C(2) D(1)", { x: 60, y: 560, size: 10, font: bold, color: dark });
  fieldRows(
    page,
    f,
    [
      ["Devam Durumu", "A"],
      ["Sorumluluk Duygusu", "A"],
      ["İşi Vaktinde ve Tam Yapma", "B"],
      ["Grup Çalışmasına Yatkınlık", "A"],
      ["Kendisini Geliştirme İsteği", "B"],
    ],
    535,
  );
  const r: Region = { page: 1, x: 320, y: 200, w: 220, h: 150, label: "Amirin Kaşe ve İmzası" };
  box(page, r, regular);
  await placeImage(doc, page, stampPng({ seed: 9 }), r, 4);
  page.drawText("SENTETİK TEST BELGESİDİR", { x: 60, y: 30, size: 7, font: regular, color: rgb(0.8, 0.2, 0.2) });
  return Buffer.from(await doc.save());
}

export async function buildSignedAcceptance(o: { person: Person }) {
  const { doc, regular, bold } = await newDoc();
  const page = doc.addPage([A4.width, A4.height]);
  page.drawText("T.C. ÖRNEK ÜNİVERSİTESİ – SU ÜRÜNLERİ FAKÜLTESİ", { x: 60, y: 770, size: 11, font: bold, color: dark });
  page.drawText("ZORUNLU STAJ KABUL BELGESİ (FAKÜLTE ONAYLI)", { x: 60, y: 748, size: 12.5, font: bold, color: dark });
  const text = `${o.person.fullName} (${o.person.studentNo}) isimli öğrencimizin ${o.person.companyName} bünyesinde ${o.person.startDate} – ${o.person.endDate} tarihleri arasında yapacağı zorunlu staj fakültemizce uygun görülmüştür. Öğrencinin sigorta girişi fakültemiz tarafından yapılacaktır.`;
  page.drawText(text, { x: 60, y: 700, size: 10.5, font: regular, color: dark, maxWidth: 475, lineHeight: 17 });
  const r: Region = { page: 1, x: 330, y: 420, w: 210, h: 140, label: "Staj Komisyonu Başkanı" };
  box(page, r, regular);
  await placeImage(doc, page, signaturePng({ seed: 41 }), { ...r, h: 70, y: 490 });
  await placeImage(doc, page, stampPng({ seed: 2 }), { ...r, h: 80 });
  page.drawText("SENTETİK TEST BELGESİDİR", { x: 60, y: 30, size: 7, font: regular, color: rgb(0.8, 0.2, 0.2) });
  return Buffer.from(await doc.save());
}

export async function buildInfoPdf(title: string, paragraphs: string[]) {
  const { doc, regular, bold } = await newDoc();
  let page = doc.addPage([A4.width, A4.height]);
  page.drawText(title, { x: 60, y: 780, size: 13, font: bold, color: dark });
  let y = 750;
  for (const para of paragraphs) {
    const lines = Math.ceil(regular.widthOfTextAtSize(para, 10) / 470) + 1;
    if (y - lines * 15 < 60) {
      page = doc.addPage([A4.width, A4.height]);
      y = 780;
    }
    page.drawText(para, { x: 60, y, size: 10, font: regular, color: dark, maxWidth: 470, lineHeight: 15 });
    y -= lines * 15 + 8;
  }
  return Buffer.from(await doc.save());
}
