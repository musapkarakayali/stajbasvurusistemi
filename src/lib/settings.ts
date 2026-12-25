import { db } from "./db";

export type ExportColumn = { key: string; header: string; enabled: boolean };

/** Tüm ayarların varsayılan değerleri. Yönetici panelinden değiştirilebilir. */
export const DEFAULT_SETTINGS = {
  "institution.name": "Örnek Üniversitesi Su Ürünleri Fakültesi",
  "institution.department": "Su Ürünleri Mühendisliği Bölümü",
  "bureau.email": "staj-burosu@example.edu.tr",
  "bureau.subject": "Staj Sigorta Girişi – {{count}} öğrenci ({{date}})",
  "bureau.body":
    "Sayın Staj Bürosu,\n\nStaj komisyonumuzca incelenip uygun bulunan {{count}} öğrencinin sigorta girişi için gerekli bilgileri ekteki Excel dosyasında bilgilerinize sunarız.\n\nSaygılarımızla,\nStaj Komisyonu",
  "commission.chairEmail": "komisyon@example.edu.tr",
  // Sütunlar docs/referans/sigorta-excel-sablonu.xlsx dosyasındaki başlıklardan alınmıştır.
  "insurance.columns": [
    { key: "rowNo", header: "Sıra No", enabled: true },
    { key: "fullName", header: "Adı Soyadı", enabled: true },
    { key: "tcKimlikNo", header: "T.C. Kimlik No / Yabancı Uyruk Kimlik No", enabled: true },
    { key: "department", header: "Bölümü", enabled: true },
    { key: "studentNo", header: "Öğrenci Numarası", enabled: true },
    { key: "studentPhone", header: "Öğrenci Cep Tel No.", enabled: true },
    { key: "birthDate", header: "Doğum Tarihi (gün-ay-yıl)", enabled: true },
    { key: "saturday", header: "Cumartesi Günü Dahil - Değil", enabled: true },
    { key: "startDate", header: "Staj Başlangıç Tarihi", enabled: true },
    { key: "endDate", header: "Staj Bitiş Tarihi", enabled: true },
    { key: "workDays", header: "Staj Gün Sayısı", enabled: true },
    { key: "email", header: "E-posta (işe giriş bildirgesi için)", enabled: true },
    { key: "internshipName", header: "Stajın Adı", enabled: true },
    { key: "companyName", header: "Staj Yaptığı İşletme Adı", enabled: true },
    { key: "companyAddress", header: "İşletme Adresi", enabled: true },
    { key: "employeeCount", header: "İşletmede Çalışan Personel Sayısı", enabled: true },
    { key: "contactPhone", header: "İşletmedeki İlgili Kişi Tel", enabled: true },
    { key: "taxNumber", header: "İşletme Vergi Numarası", enabled: true },
    { key: "taxOffice", header: "İşletme Vergi Dairesi", enabled: true },
    { key: "bankName", header: "Banka Adı", enabled: true },
    { key: "iban", header: "IBAN Numarası", enabled: true },
  ] as ExportColumn[],
  "advisor.provider": "FILE_EXPORT",
  "advisor.columns": [
    { key: "firstName", header: "Öğrenci Adı", enabled: true },
    { key: "lastName", header: "Öğrenci Soyadı", enabled: true },
    { key: "studentNo", header: "Öğrenci Numarası", enabled: true },
    { key: "startDate", header: "Staj Başlangıç Tarihi", enabled: true },
    { key: "endDate", header: "Staj Bitiş Tarihi", enabled: true },
    { key: "companyName", header: "Firma Adı", enabled: true },
  ] as ExportColumn[],
  "ai.documentProvider": "local-rules",
  "ai.chatMinScore": 0.5,
  "calendar.workWeek": [1, 2, 3, 4, 5],
  "calendar.saturdayOptional": true,
  "calendar.notes":
    "Staj süresi ve çalışma günü kuralları yönetmelik/yönergeye göre yetkili tarafından yapılandırılmalıdır.",
  "upload.maxSizeMb": 10,
};

export type SettingKey = keyof typeof DEFAULT_SETTINGS;
type SettingValue<K extends SettingKey> = (typeof DEFAULT_SETTINGS)[K];

export async function getSetting<K extends SettingKey>(key: K): Promise<SettingValue<K>> {
  const row = await db.systemSetting.findUnique({ where: { key } });
  if (!row) return DEFAULT_SETTINGS[key];
  try {
    return JSON.parse(row.value) as SettingValue<K>;
  } catch {
    return DEFAULT_SETTINGS[key];
  }
}

export async function setSetting<K extends SettingKey>(key: K, value: SettingValue<K>, userId?: string) {
  const v = JSON.stringify(value);
  await db.systemSetting.upsert({
    where: { key },
    create: { key, value: v, updatedBy: userId },
    update: { value: v, updatedBy: userId },
  });
}

export async function getAllSettings() {
  const rows = await db.systemSetting.findMany();
  const out: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) {
    try {
      out[r.key] = JSON.parse(r.value);
    } catch {}
  }
  return out as typeof DEFAULT_SETTINGS;
}

export function fillTemplate(tpl: string, vars: Record<string, string | number>) {
  return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => String(vars[k] ?? ""));
}
