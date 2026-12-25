/**
 * Form şablon tanımları (SENTETİK). Gerçek kurum formları teslim edildiğinde
 * alan etiketleri ve imza/kaşe bölgeleri yönetici panelindeki kural parametrelerinden
 * güncellenir; buradaki değerler yalnızca başlangıç (seed) değerleridir.
 *
 * Koordinatlar PDF kullanıcı uzayındadır (pt, sol-alt köşe orijin). A4 = 595 x 842.
 */

export type Region = { page: number; x: number; y: number; w: number; h: number; label: string };

export const A4 = { width: 595.28, height: 841.89 };

export const APPLICATION_FORM = {
  formCode: "SUF-STJ-F01",
  currentVersion: "2026.1",
  title: "ZORUNLU STAJ BAŞVURU VE KABUL FORMU",
  expectedPages: 2,
  fields: {
    fullName: "Öğrenci Adı Soyadı",
    studentNo: "Öğrenci Numarası",
    tcKimlikNo: "T.C. Kimlik No",
    phone: "Cep Telefonu",
    email: "E-posta",
    department: "Bölümü / Sınıfı",
    companyName: "Firma Adı",
    companyAddress: "Firma Adresi",
    companyPhone: "Firma Telefonu",
    startDate: "Staj Başlangıç Tarihi",
    endDate: "Staj Bitiş Tarihi",
    workDays: "Staj Gün Sayısı",
    saturday: "Cumartesi",
    supervisor: "Yetkili Adı Soyadı",
    supervisorTitle: "Unvanı",
  },
  regions: {
    studentSignature: { page: 1, x: 330, y: 90, w: 210, h: 80, label: "Öğrenci imzası" } as Region,
    companySignature: { page: 2, x: 60, y: 420, w: 220, h: 90, label: "Firma yetkilisi imzası" } as Region,
    companyStamp: { page: 2, x: 320, y: 390, w: 220, h: 150, label: "Firma kaşesi" } as Region,
  },
};

export const FEE_FORM = {
  formCode: "SUF-STJ-EK2",
  currentVersion: "2026.1",
  title: "STAJ ÜCRETİ İŞSİZLİK FONU KATKI BAŞVURU FORMU (EK-2)",
  expectedPages: 1,
  fields: {
    fullName: "Öğrenci Adı Soyadı",
    studentNo: "Öğrenci Numarası",
    companyName: "İşletme Adı",
    taxNumber: "Vergi Numarası",
    taxOffice: "Vergi Dairesi",
    employeeCount: "Çalışan Sayısı",
    bankName: "Banka Adı",
    iban: "IBAN",
    wage: "Ödenecek Ücret",
  },
  regions: {
    companySignature: { page: 1, x: 60, y: 120, w: 220, h: 90, label: "İşletme yetkilisi imzası" } as Region,
    companyStamp: { page: 1, x: 320, y: 100, w: 220, h: 150, label: "İşletme kaşesi" } as Region,
  },
};

export const STUDENT_EXCEL = {
  requiredHeaders: [
    "Adı Soyadı",
    "T.C. Kimlik No",
    "Bölümü",
    "Öğrenci Numarası",
    "Öğrenci Cep Tel No.",
    "Doğum Tarihi",
    "Cumartesi Günü Dahil - Değil",
    "Staj Başlangıç Tarihi",
    "Staj Bitiş Tarihi",
    "Staj Gün Sayısı",
    "E-posta",
    "Staj Yaptığı İşletme Adı",
  ],
};
