import { APPLICATION_FORM as AF, FEE_FORM as FF, STUDENT_EXCEL } from "./templates";

/**
 * Başlangıç kural seti. Yalnızca görüşmelerde AÇIKÇA geçen kontrol alanlarını içerir.
 * Hocanın 23–24 maddelik kesin listesi teslim edildiğinde kurallar yönetici panelinden
 * eklenecek/güncellenecektir. Bu liste o listenin tamamı DEĞİLDİR.
 */
export type SeedRule = {
  code: string;
  name: string;
  docType: string;
  checker: string;
  params: Record<string, unknown>;
  severity: "ERROR" | "WARNING" | "INFO";
  studentMessage?: string;
  description?: string;
};

const SRC = "Görüşmede geçen bilinen madde (kesin liste bekleniyor)";
export const RULE_SOURCE = SRC;

export const DEFAULT_RULES: SeedRule[] = [
  // ---- Staj başvuru formu
  { code: "AF_FORMAT", name: "Dosya biçimi ve bütünlüğü", docType: "APPLICATION_FORM", checker: "file.format", params: {}, severity: "ERROR" },
  { code: "AF_PAGES", name: "Eksik / kesilmiş sayfa", docType: "APPLICATION_FORM", checker: "pdf.pageCount", params: { expectedPages: AF.expectedPages }, severity: "ERROR" },
  { code: "AF_LAYOUT", name: "Sayfa düzeni (LibreOffice / farklı ofis programı bozulması)", docType: "APPLICATION_FORM", checker: "pdf.layout", params: { pageSize: "A4", expectedPages: AF.expectedPages }, severity: "WARNING" },
  { code: "AF_READABLE", name: "Belgenin okunabilirliği", docType: "APPLICATION_FORM", checker: "pdf.readability", params: {}, severity: "ERROR" },
  { code: "AF_SCAN", name: "Tarama kalitesi", docType: "APPLICATION_FORM", checker: "pdf.scanQuality", params: { minContrast: 35 }, severity: "WARNING" },
  { code: "AF_VERSION", name: "Güncel form kullanımı", docType: "APPLICATION_FORM", checker: "form.version", params: { formCode: AF.formCode }, severity: "ERROR" },
  { code: "AF_AGE", name: "Eski tarihli (≈5 yıl önceki) şablon", docType: "APPLICATION_FORM", checker: "form.age", params: { formCode: AF.formCode, maxAgeYears: 4 }, severity: "ERROR" },
  {
    code: "AF_REQUIRED",
    name: "Eksik bilgi kontrolü",
    docType: "APPLICATION_FORM",
    checker: "fields.required",
    params: { labels: [AF.fields.fullName, AF.fields.studentNo, AF.fields.tcKimlikNo, AF.fields.phone, AF.fields.companyName, AF.fields.companyAddress, AF.fields.companyPhone, AF.fields.startDate, AF.fields.endDate, AF.fields.supervisor] },
    severity: "ERROR",
  },
  { code: "AF_IDENTITY", name: "Öğrenci bilgilerinin profil ile tutarlılığı", docType: "APPLICATION_FORM", checker: "identity.match", params: { nameLabel: AF.fields.fullName, noLabel: AF.fields.studentNo }, severity: "ERROR" },
  { code: "AF_TC", name: "T.C. kimlik numarası biçim kontrolü", docType: "APPLICATION_FORM", checker: "field.tc", params: { label: AF.fields.tcKimlikNo }, severity: "ERROR" },
  { code: "AF_PHONE", name: "Telefon numarası biçim kontrolü", docType: "APPLICATION_FORM", checker: "field.phone", params: { labels: [AF.fields.phone, AF.fields.companyPhone] }, severity: "ERROR" },
  { code: "AF_DATES", name: "Tarihlerin doğruluğu", docType: "APPLICATION_FORM", checker: "dates.valid", params: { startLabel: AF.fields.startDate, endLabel: AF.fields.endDate }, severity: "ERROR" },
  { code: "AF_DATES_MATCH", name: "Staj tarihlerinin başvuru ve takvimle uyumu", docType: "APPLICATION_FORM", checker: "dates.matchApplication", params: { startLabel: AF.fields.startDate, endLabel: AF.fields.endDate }, severity: "ERROR" },
  { code: "AF_SIG_STUDENT", name: "Öğrenci imzası", docType: "APPLICATION_FORM", checker: "region.signature", params: { region: AF.regions.studentSignature }, severity: "ERROR" },
  { code: "AF_SIG_COMPANY", name: "Firma yetkilisi imzası", docType: "APPLICATION_FORM", checker: "region.signature", params: { region: AF.regions.companySignature }, severity: "ERROR" },
  { code: "AF_STAMP", name: "Firma kaşesi bulunması", docType: "APPLICATION_FORM", checker: "region.stamp", params: { region: AF.regions.companyStamp }, severity: "ERROR" },
  {
    code: "AF_STAMP_LEGIBLE",
    name: "Kaşenin okunabilirliği",
    docType: "APPLICATION_FORM",
    checker: "region.stampLegible",
    params: { region: AF.regions.companyStamp, minDark: 0.02 },
    severity: "ERROR",
    studentMessage: "Başvuru formunuzda firma kaşesi okunamamıştır. Lütfen belgeyi kontrol ederek tekrar yükleyiniz.",
  },

  // ---- Ücret formu (Ek-2)
  { code: "FF_FORMAT", name: "Dosya biçimi ve bütünlüğü", docType: "FEE_FORM", checker: "file.format", params: {}, severity: "ERROR" },
  { code: "FF_READABLE", name: "Belgenin okunabilirliği", docType: "FEE_FORM", checker: "pdf.readability", params: {}, severity: "ERROR" },
  { code: "FF_VERSION", name: "Güncel Ek-2 formu", docType: "FEE_FORM", checker: "form.version", params: { formCode: FF.formCode }, severity: "ERROR" },
  {
    code: "FF_REQUIRED",
    name: "Eksik bilgi kontrolü",
    docType: "FEE_FORM",
    checker: "fields.required",
    params: { labels: [FF.fields.fullName, FF.fields.companyName, FF.fields.taxNumber, FF.fields.taxOffice, FF.fields.bankName, FF.fields.iban] },
    severity: "ERROR",
  },
  { code: "FF_IBAN", name: "IBAN biçim kontrolü", docType: "FEE_FORM", checker: "field.iban", params: { label: FF.fields.iban }, severity: "ERROR" },
  { code: "FF_SIG", name: "İşletme yetkilisi imzası", docType: "FEE_FORM", checker: "region.signature", params: { region: FF.regions.companySignature }, severity: "ERROR" },
  { code: "FF_STAMP", name: "İşletme kaşesi", docType: "FEE_FORM", checker: "region.stamp", params: { region: FF.regions.companyStamp }, severity: "ERROR" },

  // ---- Öğrenci Excel dosyası
  { code: "XL_FORMAT", name: "Dosya biçimi ve bütünlüğü", docType: "INSURANCE_EXCEL", checker: "file.format", params: {}, severity: "ERROR" },
  { code: "XL_HEADERS", name: "Güncel Excel şablonu", docType: "INSURANCE_EXCEL", checker: "excel.headers", params: { requiredHeaders: STUDENT_EXCEL.requiredHeaders }, severity: "ERROR" },
  {
    code: "XL_REQUIRED",
    name: "Excel zorunlu alanları",
    docType: "INSURANCE_EXCEL",
    checker: "fields.required",
    params: { labels: ["Adı Soyadı", "T.C. Kimlik No", "Öğrenci Numarası", "Öğrenci Cep Tel No.", "Staj Başlangıç Tarihi", "Staj Bitiş Tarihi", "E-posta"] },
    severity: "ERROR",
  },
  { code: "XL_TC", name: "Excel T.C. kimlik biçimi", docType: "INSURANCE_EXCEL", checker: "field.tc", params: { label: "T.C. Kimlik No" }, severity: "ERROR" },
  { code: "XL_PHONE", name: "Excel telefon biçimi", docType: "INSURANCE_EXCEL", checker: "field.phone", params: { labels: ["Öğrenci Cep Tel No."] }, severity: "ERROR" },
  { code: "XL_IDENTITY", name: "Excel öğrenci bilgisi tutarlılığı", docType: "INSURANCE_EXCEL", checker: "identity.match", params: {}, severity: "ERROR" },
  { code: "XL_DATES", name: "Excel tarihleri başvuruyla uyumlu", docType: "INSURANCE_EXCEL", checker: "dates.matchApplication", params: {}, severity: "ERROR" },
];
