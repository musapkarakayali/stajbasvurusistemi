export const ROLES = ["STUDENT", "COMMISSION", "ADVISOR", "ADMIN"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: "Öğrenci",
  COMMISSION: "Staj Komisyonu",
  ADVISOR: "Danışman",
  ADMIN: "Sistem Yöneticisi",
};

export const APP_STATUS = {
  DRAFT: "DRAFT",
  AUTO_CHECKING: "AUTO_CHECKING",
  NEEDS_STUDENT_ACTION: "NEEDS_STUDENT_ACTION",
  UNDER_REVIEW: "UNDER_REVIEW",
  REVISION_REQUESTED: "REVISION_REQUESTED",
  REJECTED: "REJECTED",
  APPROVED: "APPROVED",
  SENT_TO_BUREAU: "SENT_TO_BUREAU",
  INTERNSHIP_ACTIVE: "INTERNSHIP_ACTIVE",
  DIARY_REVIEW: "DIARY_REVIEW",
  DIARY_REVISION: "DIARY_REVISION",
  INTERNSHIP_APPROVED: "INTERNSHIP_APPROVED",
  TRANSFERRED_TO_ADVISOR: "TRANSFERRED_TO_ADVISOR",
} as const;
export type AppStatus = (typeof APP_STATUS)[keyof typeof APP_STATUS];

export type Tone = "gray" | "blue" | "amber" | "red" | "green" | "violet" | "teal" | "indigo";

export const APP_STATUS_META: Record<AppStatus, { label: string; tone: Tone; studentHint: string }> = {
  DRAFT: { label: "Taslak", tone: "gray", studentHint: "Başvurunuz taslak olarak kaydedildi. Eksikleri tamamlayıp gönderebilirsiniz." },
  AUTO_CHECKING: { label: "Gönderim bekliyor", tone: "gray", studentHint: "Başvurunuzu komisyona gönderiniz." },
  NEEDS_STUDENT_ACTION: { label: "Gönderim bekliyor", tone: "amber", studentHint: "Belgelerinizi gözden geçirip komisyona gönderebilirsiniz." },
  UNDER_REVIEW: { label: "Komisyon incelemesinde", tone: "indigo", studentHint: "Başvurunuz staj komisyonu tarafından inceleniyor." },
  REVISION_REQUESTED: { label: "Düzeltme bekliyor", tone: "amber", studentHint: "Komisyon bazı belgelerde düzeltme istedi. Yalnızca işaretlenen belgeleri yeniden yüklemeniz yeterlidir." },
  REJECTED: { label: "Reddedildi", tone: "red", studentHint: "Başvurunuz reddedildi. Gerekçeyi aşağıda görebilirsiniz." },
  APPROVED: { label: "Onaylandı – büroya gönderime hazır", tone: "teal", studentHint: "Başvurunuz onaylandı. Sigorta işlemleri için staj bürosuna gönderilmeyi bekliyor." },
  SENT_TO_BUREAU: { label: "Sigorta işlemleri", tone: "violet", studentHint: "Sigorta aktarım süreci başladı. İmzalı belgeniz yüklendiğinde bilgilendirileceksiniz." },
  INTERNSHIP_ACTIVE: { label: "Staj devam ediyor", tone: "blue", studentHint: "İmzalı belgeniz hazır. Staja başlamadan önce işe giriş bildirgenizi e-Devlet üzerinden kontrol ediniz." },
  DIARY_REVIEW: { label: "Defter incelemesinde", tone: "indigo", studentHint: "Staj defteriniz komisyon tarafından inceleniyor." },
  DIARY_REVISION: { label: "Defter düzeltmesi bekleniyor", tone: "amber", studentHint: "Defterinizde düzeltilmesi gereken sayfalar var. Yalnızca o sayfaları yeniden yükleyiniz." },
  INTERNSHIP_APPROVED: { label: "Staj onaylandı", tone: "green", studentHint: "Stajınız komisyon tarafından onaylandı. Danışman listesine aktarım bekleniyor." },
  TRANSFERRED_TO_ADVISOR: { label: "Danışman not girişi bekleniyor", tone: "green", studentHint: "Staj süreciniz staj komisyonu tarafından tamamlanmıştır. Danışmanınızın not girişi beklenmektedir." },
};

/** Öğrenciye gösterilen süreç zaman çizelgesi. */
export const STUDENT_TIMELINE: { key: string; label: string; statuses: AppStatus[] }[] = [
  { key: "created", label: "Başvuru oluşturuldu", statuses: ["DRAFT", "NEEDS_STUDENT_ACTION", "AUTO_CHECKING"] },
  { key: "review", label: "Komisyon incelemesinde", statuses: ["UNDER_REVIEW", "REVISION_REQUESTED", "REJECTED", "APPROVED"] },
  { key: "bureau", label: "Sigorta işlemleri", statuses: ["SENT_TO_BUREAU"] },
  { key: "active", label: "Staj devam ediyor", statuses: ["INTERNSHIP_ACTIVE"] },
  { key: "diary", label: "Defter incelemesinde", statuses: ["DIARY_REVIEW", "DIARY_REVISION"] },
  { key: "done", label: "Staj onaylandı", statuses: ["INTERNSHIP_APPROVED", "TRANSFERRED_TO_ADVISOR"] },
];

/** İzin verilen durum geçişleri — tüm durum değişiklikleri bu tablodan geçer. */
export const APP_TRANSITIONS: Record<AppStatus, AppStatus[]> = {
  DRAFT: ["UNDER_REVIEW"],
  AUTO_CHECKING: ["NEEDS_STUDENT_ACTION", "UNDER_REVIEW", "DRAFT"],
  NEEDS_STUDENT_ACTION: ["UNDER_REVIEW", "DRAFT"],
  UNDER_REVIEW: ["APPROVED", "REVISION_REQUESTED", "REJECTED"],
  REVISION_REQUESTED: ["UNDER_REVIEW"],
  REJECTED: [],
  APPROVED: ["SENT_TO_BUREAU", "REVISION_REQUESTED"],
  SENT_TO_BUREAU: ["INTERNSHIP_ACTIVE", "APPROVED"],
  INTERNSHIP_ACTIVE: ["DIARY_REVIEW"],
  DIARY_REVIEW: ["DIARY_REVISION", "INTERNSHIP_APPROVED"],
  DIARY_REVISION: ["DIARY_REVIEW"],
  INTERNSHIP_APPROVED: ["TRANSFERRED_TO_ADVISOR", "DIARY_REVIEW"],
  TRANSFERRED_TO_ADVISOR: [],
};

export const CHECK_RESULTS = ["PASSED", "FAILED", "MISSING", "UNREADABLE", "MANUAL_REVIEW", "NOT_CHECKED"] as const;
export type CheckResult = (typeof CHECK_RESULTS)[number];

export const CHECK_RESULT_META: Record<CheckResult, { label: string; tone: Tone }> = {
  PASSED: { label: "Başarılı", tone: "green" },
  FAILED: { label: "Hatalı", tone: "red" },
  MISSING: { label: "Eksik", tone: "red" },
  UNREADABLE: { label: "Okunamadı", tone: "amber" },
  MANUAL_REVIEW: { label: "Manuel inceleme gerekli", tone: "violet" },
  NOT_CHECKED: { label: "Kontrol edilemedi", tone: "gray" },
};

export const DOC_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  UPLOADED: { label: "Yüklendi", tone: "blue" },
  CHECKING: { label: "Yüklendi", tone: "blue" },
  CHECKED: { label: "Yüklendi", tone: "teal" },
  ACCEPTED: { label: "Kabul edildi", tone: "green" },
  REVISION_REQUESTED: { label: "Yeniden yükleme istendi", tone: "amber" },
};

export const DIARY_PAGE_META: Record<string, { label: string; tone: Tone }> = {
  PENDING: { label: "İnceleme bekliyor", tone: "gray" },
  APPROVED: { label: "Onaylandı", tone: "green" },
  REVISION_REQUESTED: { label: "Düzeltme gerekli", tone: "amber" },
  UNREADABLE: { label: "Okunamıyor", tone: "red" },
};

export const DIARY_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  UPLOADED: { label: "Yüklendi", tone: "blue" },
  ANALYZING: { label: "İncelemede", tone: "blue" },
  IN_REVIEW: { label: "İncelemede", tone: "indigo" },
  REVISION_REQUESTED: { label: "Düzeltme bekleniyor", tone: "amber" },
  APPROVED: { label: "Onaylandı", tone: "green" },
};

export const CHANNELS = ["IN_APP", "EMAIL", "TELEGRAM", "WHATSAPP", "PUSH"] as const;
export type Channel = (typeof CHANNELS)[number];
export const CHANNEL_LABELS: Record<Channel, string> = {
  IN_APP: "Uygulama içi",
  EMAIL: "E-posta",
  TELEGRAM: "Telegram",
  WHATSAPP: "WhatsApp",
  PUSH: "Tarayıcı / PWA bildirimi",
};

export const DELIVERY_STATUS_META: Record<string, { label: string; tone: Tone }> = {
  SENDING: { label: "Gönderiliyor", tone: "blue" },
  SENT: { label: "Gönderildi", tone: "green" },
  SIMULATED: { label: "Simüle edildi", tone: "amber" },
  FAILED: { label: "Başarısız", tone: "red" },
  SKIPPED: { label: "Atlandı", tone: "gray" },
  DRAFT: { label: "Taslak", tone: "gray" },
  PENDING: { label: "Bekliyor", tone: "blue" },
  DONE: { label: "Tamamlandı", tone: "green" },
  CANCELLED: { label: "İptal", tone: "gray" },
};

export const CALENDAR_EVENT_TYPES: Record<string, { label: string; tone: Tone }> = {
  SEMESTER: { label: "Dönem", tone: "blue" },
  EXAM: { label: "Sınav dönemi", tone: "violet" },
  HOLIDAY: { label: "Resmî tatil", tone: "red" },
  HALF_HOLIDAY: { label: "Yarım gün tatil", tone: "amber" },
  INTERNSHIP_WINDOW: { label: "Staj yapılabilecek dönem", tone: "green" },
  DEADLINE: { label: "Son başvuru / teslim", tone: "amber" },
  OTHER: { label: "Diğer", tone: "gray" },
};

export const PORTAL_CATEGORIES: Record<string, string> = {
  GUIDELINE: "Yönerge",
  REGULATION: "Yönetmelik",
  FORM: "Başvuru formu",
  TEMPLATE: "Excel / şablon",
  INFO: "Bilgilendirme",
};

export const KNOWLEDGE_KINDS: Record<string, string> = {
  GUIDELINE: "Staj yönergesi",
  REGULATION: "Yönetmelik",
  DEPARTMENT_RULE: "Bölüm kuralı",
  FACULTY_RULE: "Fakülte kuralı",
  FAQ: "Sık sorulan soru",
  ANNOUNCEMENT: "Duyuru",
};

export const NOTIFICATION_EVENTS: Record<string, string> = {
  APPLICATION_SUBMITTED: "Başvuru tamamlandı",
  CHECK_STARTED: "Evrak kontrolü başladı",
  CHECK_ISSUES: "Eksik / hatalı belge bulundu",
  REUPLOAD_REQUESTED: "Yeniden yükleme istendi",
  APPLICATION_APPROVED: "Başvuru onaylandı",
  APPLICATION_REJECTED: "Başvuru reddedildi",
  SENT_TO_BUREAU: "Evrak staj bürosuna gönderildi",
  SIGNED_DOC_UPLOADED: "İmzalı belge eklendi",
  DIARY_UPLOADED: "Staj defteri yüklendi",
  DIARY_REVIEWED: "Defter incelemesi tamamlandı",
  DIARY_PAGE_REVISION: "Sayfa düzeltmesi istendi",
  SICIL_ARCHIVED: "Sicil fişi arşive eklendi",
  INTERNSHIP_APPROVED: "Staj onaylandı",
  ADVISOR_TRANSFERRED: "Danışman aktarımı tamamlandı",
  CHAT_ANSWERED: "Chatbot sorusu cevaplandı",
  CHAT_VERIFIED: "Chatbot yanıtı doğrulandı",
  CHAT_ESCALATED: "Chatbot sorusu komisyona iletildi",
  NEW_SUBMISSION: "Yeni başvuru incelemeye düştü",
  EXTRA_DOC_REQUESTED: "İstisnai belge talebi",
};
