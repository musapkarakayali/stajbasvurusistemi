import { demoAnswers } from "./demo-answers";
import { importCivaFaq } from "./civa-faq";
/**
 * Demo / test verisi. TAMAMEN SENTETİKTİR — gerçek öğrenci, firma veya kimlik bilgisi içermez.
 *
 * Senaryolar elle veritabanına yazılmaz; gerçek servisler (yükleme → 
 * komisyon kararı → sigorta partisi → defter → sicil → danışman aktarımı) üzerinden
 * oluşturulur. Böylece seed aynı zamanda uçtan uca bir entegrasyon testi işlevi görür.
 */
import { addFirstStudents } from "./first-students";
import bcrypt from "bcryptjs";
import { db } from "../src/lib/db";
import { storage, newKey } from "../src/lib/storage";
import { APPLICATION_FORM, FEE_FORM } from "../src/lib/analysis/templates";
import { buildApplicationForm, buildDiary, buildFeeForm, buildInfoPdf, buildSicilFisi, buildSignedAcceptance, buildUnreadableScan, type AppFormOptions, type Person } from "../src/lib/fixtures/pdf";
import { buildStudentExcel, fakeIban, fakeTc, keyToTr, referenceTemplate } from "../src/lib/fixtures/scenario";
import { decideApplication, submitApplication, transition, uploadDocument, uploadSignedAcceptance } from "../src/lib/services/applications";
import { createInsuranceBatch, sendInsuranceBatch } from "../src/lib/services/insurance";
import { approveInternship, finishDiaryReview, reviewDiaryPage, uploadDiary } from "../src/lib/services/diary";
import { archiveSicil } from "../src/lib/services/sicil";
import { transferToAdvisors } from "../src/lib/services/advisor";
import { reindexKnowledgeDocument, reviewChatMessage } from "../src/lib/chat/knowledge";
import { askQuestion } from "../src/lib/chat/engine";
import { addWorkDays, buildContext, toKey } from "../src/lib/calendar/engine";
import { termString } from "../src/lib/chat/text";
import { normalizeTr } from "../src/lib/validators";

const PASSWORD = "Demo123!";
const d = (s: string) => new Date(`${s}T00:00:00.000Z`);

async function main() {
  console.log("→ Seed başlıyor (sentetik veri)");
  if (process.env.SMTP_HOST || process.env.TELEGRAM_BOT_TOKEN || process.env.WHATSAPP_CLOUD_TOKEN) throw new Error("Demo kurulumu için harici gönderim kanallarını kapatınız.");
  if (await db.faculty.count() || await db.user.count()) throw new Error("Kurulum için boş demo şeması gerekiyor.");
  const hash = await bcrypt.hash(PASSWORD, 10);

  // ---------------------------------------------------------- Kurum
  const faculty = await db.faculty.create({ data: { name: "Su Ürünleri Fakültesi", code: "SUF" } });
  const dept = await db.department.create({ data: { name: "Su Ürünleri Mühendisliği", code: "SUM", facultyId: faculty.id } });

  // ---------------------------------------------------------- Kullanıcılar
  const mkUser = (email: string, role: string, firstName: string, lastName: string, extra: Record<string, unknown> = {}) =>
    db.user.create({ data: { email, role, firstName, lastName, passwordHash: hash, departmentId: dept.id, ...extra } });
  const admin = await mkUser("admin@demo.edu.tr", "ADMIN", "Sistem", "Yöneticisi", { title: "Bilgi İşlem" });
  const chair = await mkUser("komisyon@demo.edu.tr", "COMMISSION", "Demo", "Komisyon Başkanı", { isCommissionChair: true, title: "Doç. Dr." });
  const member = await mkUser("komisyon2@demo.edu.tr", "COMMISSION", "Demo", "Komisyon Üyesi", { title: "Dr. Öğr. Üyesi" });
  const adv1 = await mkUser("danisman@demo.edu.tr", "ADVISOR", "Demo", "Danışman Bir", { title: "Dr. Öğr. Üyesi" });
  const adv2 = await mkUser("danisman2@demo.edu.tr", "ADVISOR", "Demo", "Danışman İki", { title: "Doç. Dr." });

  // ---------------------------------------------------------- Belge türleri ve kurallar
  const types = await Promise.all([
    db.documentType.create({ data: { code: "APPLICATION_FORM", name: "Staj başvuru formu", description: "Öğrenci, firma ve staj bilgilerini içeren; öğrenci ve firma yetkilisi tarafından imzalanmış, firma kaşeli form.", requiredFor: "ALL", accept: ".pdf", sortOrder: 1 } }),
    db.documentType.create({ data: { code: "FEE_FORM", name: "Ücret formu (Ek-2)", description: "Yalnızca ücretli stajda: işsizlik fonu katkı başvuru formu (Ek-2).", requiredFor: "PAID", accept: ".pdf", sortOrder: 2 } }),
    db.documentType.create({ data: { code: "INSURANCE_EXCEL", name: "Sigorta bilgi Excel dosyası", description: "Portaldaki güncel Excel şablonu doldurularak yüklenir.", requiredFor: "ALL", accept: ".xlsx", sortOrder: 3 } }),
    db.documentType.create({ data: { code: "SIGNED_ACCEPTANCE", name: "İmzalı staj kabul belgesi", description: "Komisyon tarafından imzalanıp taranarak öğrenciye iletilen belge.", requiredFor: "NONE", accept: ".pdf", sortOrder: 4, uploadedBy: "COMMISSION" } }),
    db.documentType.create({ data: { code: "EXTRA", name: "İstisnai ek belge", description: "Yalnızca komisyonun gerekçeli talebi üzerine yüklenir.", requiredFor: "NONE", accept: ".pdf,.jpg,.jpeg,.png", sortOrder: 5 } }),
  ]);

  // ---------------------------------------------------------- Portal: formlar ve şablonlar
  const blankPerson = { fullName: "", studentNo: "", tcKimlikNo: "", phone: "", email: "", department: "", companyName: "", companyAddress: "", companyPhone: "", startDate: "", endDate: "", workDays: "", saturday: "Değil", supervisor: "", supervisorTitle: "" } as Person;
  const putRes = async (fileName: string, buf: Buffer, mime: string) => {
    const key = newKey("portal", fileName);
    await storage.put(key, buf);
    return { storageKey: key, fileName, mimeType: mime };
  };
  const pdf = "application/pdf";
  await db.portalResource.create({ data: { groupKey: "basvuru-formu", category: "FORM", title: "Zorunlu Staj Başvuru ve Kabul Formu", description: "Tüm stajlar için zorunludur. Öğrenci ve firma yetkilisi imzası ile firma kaşesi bulunmalıdır.", versionLabel: APPLICATION_FORM.currentVersion, formCode: APPLICATION_FORM.formCode, isCurrent: true, createdById: chair.id, ...(await putRes("staj-basvuru-formu-2026.1.pdf", await buildApplicationForm({ person: blankPerson, blank: true }), pdf)) } });
  await db.portalResource.create({ data: { groupKey: "basvuru-formu", category: "FORM", title: "Zorunlu Staj Başvuru ve Kabul Formu", versionLabel: "2024.1", formCode: APPLICATION_FORM.formCode, isCurrent: false, isActive: false, createdById: chair.id, description: "Eski sürüm – kullanımdan kaldırıldı." } });
  await db.portalResource.create({ data: { groupKey: "basvuru-formu", category: "FORM", title: "Staj Başvuru Formu", versionLabel: "2021.1", formCode: APPLICATION_FORM.formCode, isCurrent: false, isActive: false, createdById: chair.id, description: "Eski şablon – kullanımdan kaldırıldı." } });
  await db.portalResource.create({ data: { groupKey: "ek2-formu", category: "FORM", audience: "PAID", title: "Ek-2 Staj Ücreti İşsizlik Fonu Katkı Başvuru Formu", description: "Yalnızca ücretli staj yapacak öğrenciler içindir.", versionLabel: FEE_FORM.currentVersion, formCode: FEE_FORM.formCode, isCurrent: true, createdById: chair.id, ...(await putRes("ek-2-ucret-formu-2026.1.pdf", await buildFeeForm({ person: blankPerson, taxNumber: "", taxOffice: "", employeeCount: "", bankName: "", iban: "", wage: "", blank: true }), pdf)) } });
  await db.portalResource.create({ data: { groupKey: "sigorta-excel", category: "TEMPLATE", title: "Staj Sigorta Bilgi Excel Şablonu", description: "Staj bürosunun kullandığı şablon. Ücretli stajda işletme ve banka bilgileri de doldurulur.", versionLabel: "2026.1", isCurrent: true, createdById: chair.id, ...(await putRes("staj-sigorta-bilgi-sablonu.xlsx", referenceTemplate(), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")) } });
  await db.portalResource.create({ data: { groupKey: "staj-yonergesi", category: "GUIDELINE", title: "Staj Yönergesi", description: "Güncel yönerge metni kurum tarafından yüklenecektir. Bu dosya yer tutucudur.", versionLabel: "Bekleniyor", isCurrent: true, createdById: chair.id, ...(await putRes("staj-yonergesi-yer-tutucu.pdf", await buildInfoPdf("STAJ YÖNERGESİ – YER TUTUCU", ["Bu belge yer tutucudur. Fakültenin güncel staj yönergesi staj komisyonu tarafından İçerik Yönetimi ekranından yüklendiğinde bu dosyanın yerini alacaktır.", "Sistem, yönerge içeriği paylaşılmadan herhangi bir yönerge maddesi uydurmaz."]), pdf)) } });
  await db.portalResource.create({ data: { groupKey: "staj-yonetmeligi", category: "REGULATION", title: "Staj Yönetmeliği", description: "Kurumun yayımladığı yönetmelik bağlantısı/dosyası eklenecektir.", versionLabel: "Bekleniyor", isCurrent: true, createdById: chair.id } });

  // 17 adımlı rehber – içerikler hoca tarafından paylaşılacak
  for (let i = 1; i <= 17; i++) await db.guideStep.create({ data: { stepNo: i, title: `Adım ${i}`, description: "Bu adımın infografiği ve açıklaması staj komisyonu tarafından eklenecektir.", isPlaceholder: true } });

  await db.announcement.create({ data: { title: "Akıllı Staj Yönetim Sistemi pilot kullanımda", body: "Bu sistem prototip aşamasındadır ve yalnızca sentetik (sahte) verilerle çalışmaktadır. Gerçek kişisel veri yüklemeyiniz.", isPinned: true, createdById: chair.id } });
  await db.announcement.create({ data: { title: "Başvurularda güncel form zorunluluğu", body: "Başvuru formunun yalnızca portaldaki güncel sürümü (2026.1) kabul edilmektedir. Belgeleri komisyon inceleyecektir.", createdById: chair.id } });

  // ---------------------------------------------------------- Takvim
  // Yalnızca kanunla sabit resmî tatiller "doğrulanmış" girilir. Dini bayramlar ve akademik
  // takvim tarihleri kurum tarafından girilmelidir; örnek kayıtlar "doğrulanmamış" işaretlidir.
  const cal = await db.academicCalendar.create({ data: { name: "2026-2027 Akademik Yılı", startDate: d("2026-09-01"), endDate: d("2027-08-31"), isVerified: false, source: "Örnek – resmî akademik takvim girilmelidir" } });
  const fixed: [string, string, string?][] = [
    ["2026-07-15", "Demokrasi ve Millî Birlik Günü"],
    ["2026-08-30", "Zafer Bayramı"],
    ["2026-10-29", "Cumhuriyet Bayramı"],
    ["2027-01-01", "Yılbaşı"],
    ["2027-04-23", "Ulusal Egemenlik ve Çocuk Bayramı"],
    ["2027-05-01", "Emek ve Dayanışma Günü"],
    ["2027-05-19", "Atatürk'ü Anma, Gençlik ve Spor Bayramı"],
    ["2027-07-15", "Demokrasi ve Millî Birlik Günü"],
    ["2027-08-30", "Zafer Bayramı"],
    ["2027-10-29", "Cumhuriyet Bayramı"],
  ];
  for (const [day, title] of fixed) await db.calendarEvent.create({ data: { calendarId: cal.id, type: "HOLIDAY", title, startDate: d(day), endDate: d(day), isVerified: true, source: "2429 sayılı Kanun (sabit tarihli resmî tatil)" } });
  await db.calendarEvent.create({ data: { calendarId: cal.id, type: "HALF_HOLIDAY", title: "Cumhuriyet Bayramı arifesi (yarım gün)", startDate: d("2027-10-28"), endDate: d("2027-10-28"), isVerified: true, source: "2429 sayılı Kanun" } });
  await db.calendarEvent.create({ data: { calendarId: cal.id, type: "EXAM", title: "Bahar yarıyılı final sınavları (ÖRNEK)", startDate: d("2027-06-07"), endDate: d("2027-06-18"), isVerified: false, source: "Örnek veri – resmî takvimle değiştirilmelidir" } });
  await db.calendarEvent.create({ data: { calendarId: cal.id, type: "INTERNSHIP_WINDOW", title: "2027 yaz staj dönemi (ÖRNEK)", startDate: d("2027-06-21"), endDate: d("2027-09-17"), isVerified: false, source: "Örnek veri – yönergeye göre güncellenmelidir" } });
  await db.calendarEvent.create({ data: { calendarId: cal.id, type: "INTERNSHIP_WINDOW", title: "2026 yaz staj dönemi (ÖRNEK)", startDate: d("2026-06-22"), endDate: d("2026-09-18"), isVerified: false, source: "Örnek veri" } });
  await db.calendarEvent.create({ data: { calendarId: cal.id, type: "DEADLINE", title: "2027 yaz stajı başvuru son günü (ÖRNEK)", startDate: d("2027-05-28"), endDate: d("2027-05-28"), isVerified: false, source: "Örnek veri" } });

  const period26 = await db.internshipPeriod.create({ data: { name: "2026 Yaz Stajı", startDate: d("2026-06-22"), endDate: d("2026-09-18"), isActive: false } });
  const period27 = await db.internshipPeriod.create({ data: { name: "2027 Yaz Stajı", startDate: d("2027-06-21"), endDate: d("2027-09-17"), isActive: true } });
  const t1 = await db.internshipType.create({ data: { code: "STAJ1", name: "Zorunlu Staj I", requiredWorkDays: 20, ruleSource: "VARSAYIM – gün sayısı yönergeye göre güncellenmelidir" } });
  const t2 = await db.internshipType.create({ data: { code: "STAJ2", name: "Zorunlu Staj II", requiredWorkDays: 20, ruleSource: "VARSAYIM – gün sayısı yönergeye göre güncellenmelidir" } });

  // ---------------------------------------------------------- Defter değerlendirme kriterleri (manuel, düzenlenebilir)
  const crit = ["Günlük çalışma kayıtlarının eksiksizliği (ÖRNEK)", "Sayfaların okunabilirliği (ÖRNEK)", "Firma onayı / paraf durumu (ÖRNEK)"];
  for (const [i, name] of crit.entries()) await db.diaryCriterion.create({ data: { name, description: "Örnek manuel kriter. Kurumun kesin değerlendirme listesi geldiğinde güncellenmelidir.", sortOrder: i } });

  // ---------------------------------------------------------- Bilgi havuzu
  const k1 = await db.knowledgeDocument.create({
    data: {
      title: "Staj Süreci Bilgi Notu (görüşme notlarından derlenmiştir)",
      kind: "DEPARTMENT_RULE",
      version: "Taslak-1",
      effectiveDate: d("2026-12-01"),
      content: `Madde 1 – Ücretli stajda 3 evrak yüklenir: staj başvuru formu, ücret formu (Ek-2) ve sigorta bilgi Excel dosyası. Ücretsiz stajda 2 evrak yüklenir: staj başvuru formu ve sigorta bilgi Excel dosyası.

Madde 2 – Ek-2 ücret formu yalnızca ücretli staj yapacak öğrenciler tarafından yüklenir. Ücretsiz stajda Ek-2 formu istenmez.

Madde 3 – Staj sicil fişi öğrenci tarafından mühürlü zarf içinde staj komisyonuna elden teslim edilir. Fiş komisyon tarafından taranarak dijital arşive eklenir; öğrencinin sicil fişini sisteme yüklemesi gerekmez.

Madde 4 – Staj defteri staj bitiminde öğrenci tarafından taranarak sisteme PDF olarak yüklenir. Komisyon düzeltme istediği sayfaları belirtir; öğrenci yalnızca bu sayfaları yeniden yükler.

Madde 5 – Sigorta işlemleri için onaylanan başvurular fakülte staj bürosuna toplu olarak iletilir. Öğrenci, işe giriş bildirgesini e-Devlet üzerinden kontrol ettikten sonra staja başlamalıdır.

Madde 6 – Staj defteri ve sicil fişi incelenip staj onaylandıktan sonra öğrenci bilgileri danışmanların kullandığı listeye aktarılır. Not girişi danışman tarafından OBS üzerinden yapılır.

Madde 7 – Başvuru belgelerini staj komisyonu inceler. Düzeltme istenirse yalnızca belirtilen belgeleri yeniden yükleyiniz.

Madde 8 – Firma kuruluş gazetesi, imza sirküleri, eğitmen diploması veya SGK hizmet dökümü gibi belgeler normal süreçte istenmez. Gerekli görülürse komisyon gerekçeli istisnai belge talebi oluşturur.`,
    },
  });
  const k2 = await db.knowledgeDocument.create({ data: { title: "Staj Yönergesi (resmî metin bekleniyor)", kind: "GUIDELINE", content: "Resmî yönerge metni yüklendiğinde chatbot bu kaynağı kullanacaktır.", isPlaceholder: true, version: "Bekleniyor" } });
  await reindexKnowledgeDocument(k1.id);
  await reindexKnowledgeDocument(k2.id);
  await db.approvedAnswer.create({
    data: {
      question: "Staj başvuru formunu nereden indirebilirim?",
      answer: "Güncel staj başvuru formu, Ek-2 ücret formu ve Excel şablonu sistemdeki Evrak Merkezi sayfasında yer almaktadır. Yalnızca 'Güncel' etiketli sürümleri kullanınız. (Demo onaylı yanıt)",
      terms: termString("Staj başvuru formunu nereden indirebilirim form indir evrak merkezi şablon"),
      approvedById: chair.id,
    },
  });

  // ---------------------------------------------------------- Öğrenciler ve senaryolar
  const ctx = buildContext(await db.calendarEvent.findMany());
  const companies = [
    ["Mavi Körfez Su Ürünleri A.Ş.", "Liman Mah. Balıkçı Cad. No:12 Urla/İzmir", "0232 444 12 12", "İzmir"],
    ["Ege Kuluçka ve Yetiştiricilik Ltd.", "Sahil Yolu No:45 Bodrum/Muğla", "0252 333 45 45", "Muğla"],
    ["Karadeniz Alabalık Üretim Tesisi", "Dere Mah. Fabrika Sok. No:3 Rize", "0464 222 33 33", "Rize"],
    ["Marmara Su Kalitesi Laboratuvarı", "OSB 4. Cad. No:8 Bandırma/Balıkesir", "0266 555 66 66", "Balıkesir"],
    ["Akdeniz Balık İşleme San. A.Ş.", "Serbest Bölge 2. Ada Mersin", "0324 777 88 88", "Mersin"],
  ];
  type Scenario = {
    first: string; last: string; no: string; paid?: boolean; year: 2026 | 2027; start?: string; type?: "t1" | "t2";
    form?: Partial<AppFormOptions>; unreadableForm?: boolean; badDocDates?: boolean; docPhone?: string;
    flow: "draft" | "check" | "anyway" | "review" | "revision" | "approved" | "sent" | "active" | "diary" | "diaryIssues" | "diaryRevision" | "internshipApproved" | "transferred";
  };
  const scenarios: Scenario[] = [
    { first: "Elif", last: "Yılmaz", no: "220101001", paid: true, year: 2027, flow: "review" },
    { first: "Can", last: "Öztürk", no: "220101002", year: 2027, form: { studentSignature: "none" }, flow: "check" },
    { first: "Zeynep", last: "Arslan", no: "220101003", year: 2027, form: { studentSignature: "faint" }, flow: "anyway" },
    { first: "Mert", last: "Şahin", no: "220101004", year: 2027, form: { stamp: "faint" }, flow: "check" },
    { first: "Selin", last: "Aydın", no: "220101005", year: 2027, form: { version: "2024.1" }, flow: "check" },
    { first: "Burak", last: "Koç", no: "220101006", year: 2027, form: { version: "2021.1", oldLayout: true }, flow: "check" },
    { first: "Deniz", last: "Kurt", no: "220101007", year: 2027, form: { brokenLayout: true }, flow: "check" },
    { first: "Ece", last: "Polat", no: "220101008", year: 2027, form: {}, flow: "check" },
    { first: "Emre", last: "Çelik", no: "220101009", year: 2027, docPhone: "0532 12 34", flow: "check" },
    { first: "Gizem", last: "Doğan", no: "220101010", year: 2027, badDocDates: true, flow: "check" },
    { first: "Kaan", last: "Yıldız", no: "220101011", year: 2027, unreadableForm: true, flow: "check" },
    { first: "Melis", last: "Aksoy", no: "220101012", year: 2027, form: { onlyFirstPage: true }, flow: "check" },
    { first: "Ozan", last: "Erdem", no: "220101013", year: 2027, paid: true, flow: "approved" },
    { first: "Buse", last: "Tan", no: "220101014", year: 2027, flow: "approved" },
    { first: "Nazlı", last: "Ergin", no: "220101015", year: 2027, flow: "revision" },
    { first: "Arda", last: "Güler", no: "210101016", year: 2026, flow: "sent" },
    { first: "İrem", last: "Şen", no: "210101017", year: 2026, flow: "active" },
    { first: "Onur", last: "Bal", no: "210101018", year: 2026, flow: "diary" },
    { first: "Ceren", last: "Uçar", no: "210101019", year: 2026, flow: "diaryIssues" },
    { first: "Tolga", last: "Ay", no: "210101020", year: 2026, flow: "diaryRevision" },
    { first: "Pınar", last: "Ekin", no: "210101021", year: 2026, paid: true, flow: "internshipApproved" },
    { first: "Yusuf", last: "Kara", no: "210101022", year: 2026, flow: "transferred" },
    { first: "Hakan", last: "Demir", no: "230101023", year: 2027, flow: "draft" },
  ];

  const sentForBatch: string[] = [];
  const advanced: { appId: string; s: Scenario; person: Person; userId: string; profileId: string }[] = [];
  let i = 0;
  for (const s of scenarios) {
    i++;
    const email = `${normalizeTr(s.first)}.${normalizeTr(s.last)}@ogr.demo.edu.tr`;
    const phone = `053${(i % 9) + 1} ${String(100 + i).padStart(3, "0")} ${String(10 + i).slice(-2)} ${String(40 + i).slice(-2)}`;
    const user = await db.user.create({ data: { email, role: "STUDENT", firstName: s.first, lastName: s.last, phone, passwordHash: hash, departmentId: dept.id } });
    const profile = await db.studentProfile.create({ data: { userId: user.id, studentNo: s.no, tcKimlikNo: fakeTc(1000 + i), birthDate: d(`200${3 + (i % 3)}-0${(i % 9) + 1}-1${i % 9}`), classYear: s.year === 2026 ? 4 : 3, advisorId: i % 2 ? adv1.id : adv2.id } });
    await db.notificationPreference.createMany({ data: [{ userId: user.id, channel: "IN_APP", enabled: true }, { userId: user.id, channel: "EMAIL", enabled: true, address: email }, { userId: user.id, channel: "TELEGRAM", enabled: i % 3 === 0, address: i % 3 === 0 ? `@demo_ogrenci_${i}` : null }] });

    const [cn, ca, cp, city] = companies[i % companies.length];
    const company = await db.company.create({ data: { name: cn, address: ca, phone: cp, city, contactPerson: "Yetkili Mühendis", contactPhone: cp, taxNumber: s.paid ? String(1234567000 + i) : null, taxOffice: s.paid ? `${city} Vergi Dairesi` : null, employeeCount: 20 + i } });
    const startKey = s.start ?? (s.year === 2027 ? "2027-07-05" : "2026-07-06");
    const type = s.type === "t2" ? t2 : t1;
    const endKey = addWorkDays(startKey, type.requiredWorkDays!, ctx, false)!;
    const app = await db.internshipApplication.create({
      data: {
        studentId: profile.id,
        periodId: s.year === 2027 ? period27.id : period26.id,
        typeId: type.id,
        companyId: company.id,
        startDate: d(startKey),
        endDate: d(endKey),
        workDays: type.requiredWorkDays,
        isPaid: !!s.paid,
        bankName: s.paid ? "Örnek Katılım Bankası" : null,
        iban: s.paid ? fakeIban(i) : null,
      },
    });
    await db.applicationStatusHistory.create({ data: { applicationId: app.id, toStatus: "DRAFT", actorId: user.id, note: "Başvuru oluşturuldu" } });

    const person: Person = {
      fullName: `${s.first} ${s.last}`,
      studentNo: s.no,
      tcKimlikNo: profile.tcKimlikNo!,
      phone: s.docPhone ?? phone,
      email,
      department: "Su Ürünleri Mühendisliği / " + profile.classYear,
      companyName: cn,
      companyAddress: s.first === "Ece" ? "" : ca,
      companyPhone: s.first === "Ece" ? "" : cp,
      startDate: keyToTr(s.badDocDates ? endKey : startKey),
      endDate: keyToTr(s.badDocDates ? startKey : endKey),
      workDays: String(type.requiredWorkDays),
      saturday: "Değil",
      supervisor: "Yetkili Mühendis",
      supervisorTitle: "Su Ürünleri Mühendisi",
    };
    if (s.flow === "draft") {
      await uploadDocument({ appId: app.id, typeCode: "APPLICATION_FORM", fileName: "basvuru-formu.pdf", data: await buildApplicationForm({ person }), userId: user.id });
      continue;
    }
    const formBuf = s.unreadableForm ? await buildUnreadableScan(2) : await buildApplicationForm({ person, ...s.form });
    await uploadDocument({ appId: app.id, typeCode: "APPLICATION_FORM", fileName: s.unreadableForm ? "tarama.pdf" : "staj-basvuru-formu.pdf", data: formBuf, userId: user.id });
    await uploadDocument({
      appId: app.id,
      typeCode: "INSURANCE_EXCEL",
      fileName: "sigorta-bilgileri.xlsx",
      data: await buildStudentExcel({ ...person, phone, startDate: keyToTr(startKey), endDate: keyToTr(endKey), birthDate: keyToTr(toKey(profile.birthDate!)), internshipName: type.name, isPaid: !!s.paid, taxNumber: company.taxNumber ?? "", taxOffice: company.taxOffice ?? "", bankName: app.bankName ?? "", iban: app.iban ?? "" }),
      userId: user.id,
    });
    if (s.paid) {
      await uploadDocument({ appId: app.id, typeCode: "FEE_FORM", fileName: "ek-2.pdf", data: await buildFeeForm({ person, taxNumber: company.taxNumber!, taxOffice: company.taxOffice!, employeeCount: String(company.employeeCount), bankName: app.bankName!, iban: app.iban!, wage: "Asgari ücretin %30'u (örnek)" }), userId: user.id });
    }
    await submitApplication(app.id, user.id);
    const after = await db.internshipApplication.findUniqueOrThrow({ where: { id: app.id } });
    process.stdout.write(`  • ${s.first} ${s.last}: ${after.status}${s.flow === "check" || s.flow === "anyway" ? "" : ""}\n`);

    if (s.flow === "anyway") {
      continue;
    }
    if (s.flow === "check" || s.flow === "review") continue;
    if (after.status !== "UNDER_REVIEW") {
      console.warn(`  ! ${s.first} beklenmedik durumda (${after.status}); ileri akış atlandı`);
      continue;
    }
    if (s.flow === "revision") {
      const doc = await db.document.findFirstOrThrow({ where: { applicationId: app.id, type: { code: "INSURANCE_EXCEL" } } });
      await decideApplication({ appId: app.id, reviewerId: chair.id, decision: "REVISION_REQUESTED", comment: "Excel dosyasındaki doğum tarihi formatını kontrol ediniz.", revisionDocs: [{ documentId: doc.id, comment: "Doğum tarihi GG.AA.YYYY biçiminde olmalı." }] });
      continue;
    }
    await decideApplication({ appId: app.id, reviewerId: s.year === 2026 ? member.id : chair.id, decision: "APPROVED", comment: "Belgeler uygun." });
    if (s.flow === "approved") continue;
    sentForBatch.push(app.id);
    advanced.push({ appId: app.id, s, person: { ...person, phone }, userId: user.id, profileId: profile.id });
  }

  // Sigorta partisi (2026 dönemi öğrencileri)
  if (sentForBatch.length) {
    const batch = await createInsuranceBatch(sentForBatch, chair.id);
    await sendInsuranceBatch(batch.id, chair.id);
    console.log(`  • Sigorta partisi gönderildi (${sentForBatch.length} öğrenci, ${process.env.SMTP_HOST ? "SMTP" : "simülasyon"})`);
  }

  for (const a of advanced) {
    if (a.s.flow === "sent") continue;
    await uploadSignedAcceptance(a.appId, chair.id, "imzali-kabul-belgesi.pdf", await buildSignedAcceptance({ person: a.person }));
    if (a.s.flow === "active") continue;
    const issues = a.s.flow === "diaryIssues";
    await uploadDiary(a.appId, a.userId, "staj-defteri.pdf", await buildDiary({ person: a.person, startKey: "2026-07-06", pages: 20, unreadablePages: issues || a.s.flow === "diaryRevision" ? [7] : [], emptyPages: issues ? [12] : a.s.flow === "diaryRevision" ? [3] : [], seed: a.s.no.length + Number(a.s.no.slice(-2)) }));
    await archiveSicil({ studentNo: a.s.no, applicationId: a.appId, physicalDeliveredAt: "2026-09-10", receivedByName: "Demo Komisyon Başkanı", fileName: "sicil-fisi.pdf", data: await buildSicilFisi({ person: a.person, unreadable: issues }), userId: chair.id });
    if (a.s.flow === "diary" || issues) continue;
    const diary = await db.internshipDiary.findUniqueOrThrow({ where: { applicationId: a.appId }, include: { pages: true } });
    for (const p of diary.pages) {
      if (a.s.flow === "diaryRevision" && p.pageNo === 3) await reviewDiaryPage(p.id, chair.id, "REVISION_REQUESTED", "Günlük çalışma açıklaması yazılmamış. Bu güne ait yapılan işleri ekleyiniz.");
      else if (a.s.flow === "diaryRevision" && p.pageNo === 7) await reviewDiaryPage(p.id, chair.id, "UNREADABLE", "Sayfa okunamıyor; daha net tarayınız.");
      else await reviewDiaryPage(p.id, chair.id, "APPROVED");
    }
    await finishDiaryReview(diary.id, chair.id, { "Günlük çalışma kayıtlarının eksiksizliği (ÖRNEK)": a.s.flow === "diaryRevision" ? "Eksik" : "Uygun" }, a.s.flow === "diaryRevision" ? "3 ve 7. sayfalar düzeltilmeli." : "Defter uygun.");
    if (a.s.flow === "diaryRevision") continue;
    await approveInternship(a.appId, chair.id);
    if (a.s.flow === "transferred") await transferToAdvisors([a.appId], chair.id);
  }

  // ---------------------------------------------------------- Chatbot örnekleri
  const elif = await db.user.findFirstOrThrow({ where: { firstName: "Elif" } });
  const c1 = await askQuestion(elif.id, "Ücretsiz stajda hangi evrakları yüklemem gerekiyor?");
  await askQuestion(elif.id, "E-posta hesabımı nasıl değiştirebilirim?", c1.conversationId);
  await askQuestion(elif.id, "05.07.2027 tarihinde başlarsam 20 iş günü staj ne zaman biter?", c1.conversationId);
  const can = await db.user.findFirstOrThrow({ where: { firstName: "Can" } });
  const c2 = await askQuestion(can.id, "Yurt dışındaki bir firmada staj yapabilir miyim?");
  await askQuestion(can.id, "Staj sicil fişini kendim mi yüklemeliyim?", c2.conversationId);
  const buse = await db.user.findFirstOrThrow({ where: { firstName: "Buse" } });
  const c3 = await askQuestion(buse.id, "Staj sırasında hafta sonu çalışırsam sayılır mı?");
  await reviewChatMessage({ messageId: c3.message.id, reviewerId: chair.id, action: "answer", answer: "Cumartesi günlerinin staja dahil edilip edilmeyeceği başvuru formunda ve Excel dosyasında 'Cumartesi dahil / değil' olarak belirtilir. Pazar günleri iş günü sayılmaz. Kesin kural için güncel yönergeyi takip ediniz. (Demo yanıt)", addToPool: true });
  const ozan = await db.user.findFirstOrThrow({ where: { firstName: "Ozan" } });
  const c4 = await askQuestion(ozan.id, "Ek-2 formunu ücretsiz stajda da yüklemem gerekir mi?");
  await reviewChatMessage({ messageId: c4.message.id, reviewerId: chair.id, action: "approve" });

  // Yönetici & komisyon bildirim tercihleri
  for (const u of [admin, chair, member, adv1, adv2]) {
    await db.notificationPreference.createMany({ data: [{ userId: u.id, channel: "IN_APP", enabled: true }, { userId: u.id, channel: "EMAIL", enabled: u.id === chair.id, address: u.email }] });
  }
  await db.auditLog.create({ data: { actorId: admin.id, action: "system.seed", details: JSON.stringify({ note: "Sentetik demo verisi oluşturuldu" }) } });

  await addFirstStudents();
  await importCivaFaq();
  await demoAnswers(chair.id);
  const counts = await db.internshipApplication.groupBy({ by: ["status"], _count: true });
  console.log("→ Başvuru durumları:", Object.fromEntries(counts.map((c) => [c.status, c._count])));
  console.log(`→ Seed tamamlandı. Tüm demo hesapların parolası: ${PASSWORD}`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
