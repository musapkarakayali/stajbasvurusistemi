/**
 * Demo sırasında elle yüklemek için SENTETİK senaryo dosyaları üretir (fixtures/ klasörü).
 * Bilgiler taslak durumdaki demo öğrenci "Hakan Demir (230101023)" kaydından okunur;
 * böylece "doğru" dosyalar ön kontrolden geçer, diğerleri belirli kuralları bilerek ihlal eder.
 */
import fs from "node:fs";
import path from "node:path";
import { db } from "../src/lib/db";
import { buildApplicationForm, buildDiary, buildDiaryPage, buildFeeForm, buildSicilFisi, buildUnreadableScan, type Person } from "../src/lib/fixtures/pdf";
import { buildStudentExcel, fakeIban, keyToTr } from "../src/lib/fixtures/scenario";
import { toKey } from "../src/lib/calendar/engine";

const OUT = path.join(process.cwd(), "fixtures");

async function main() {
  const profile = await db.studentProfile.findFirst({
    where: { studentNo: "230101023" },
    include: { user: true, applications: { include: { company: true, type: true }, orderBy: { createdAt: "desc" }, take: 1 } },
  });
  const app = profile?.applications[0];
  if (!profile || !app || !app.company || !app.type || !app.startDate || !app.endDate) {
    console.error("Demo öğrenci 230101023 veya başvurusu bulunamadı. Önce `npm run db:reset` çalıştırın.");
    process.exit(1);
  }
  const u = profile.user;
  const startKey = toKey(app.startDate);
  const endKey = toKey(app.endDate);
  const person: Person = {
    fullName: `${u.firstName} ${u.lastName}`,
    studentNo: profile.studentNo,
    tcKimlikNo: profile.tcKimlikNo ?? "",
    phone: u.phone ?? "",
    email: u.email,
    department: `Su Ürünleri Mühendisliği / ${profile.classYear ?? 3}`,
    companyName: app.company.name,
    companyAddress: app.company.address ?? "",
    companyPhone: app.company.phone ?? "",
    startDate: keyToTr(startKey),
    endDate: keyToTr(endKey),
    workDays: String(app.workDays ?? app.type.requiredWorkDays ?? ""),
    saturday: "Değil",
    supervisor: "Yetkili Mühendis",
    supervisorTitle: "Su Ürünleri Mühendisi",
  };
  const excelBase = {
    ...person,
    birthDate: profile.birthDate ? keyToTr(toKey(profile.birthDate)) : "",
    internshipName: app.type.name,
    isPaid: false,
  };

  const files: [string, Promise<Buffer>, string][] = [
    ["01-dogru-basvuru-formu.pdf", buildApplicationForm({ person }), "Tüm kontrollerden geçmesi beklenir."],
    ["02-kasesi-soluk-basvuru-formu.pdf", buildApplicationForm({ person, stamp: "faint" }), "Firma kaşesi okunamaz → öğrenci 'YİNE DE GÖNDER' ile komisyona iletebilir."],
    ["03-kasesiz-basvuru-formu.pdf", buildApplicationForm({ person, stamp: "none" }), "Firma kaşesi yok."],
    ["04-ogrenci-imzasiz-basvuru-formu.pdf", buildApplicationForm({ person, studentSignature: "none" }), "Öğrenci imzası yok."],
    ["05-eski-surum-basvuru-formu.pdf", buildApplicationForm({ person, oldLayout: true, version: "2023.1" }), "Güncel olmayan form sürümü."],
    ["06-tek-sayfa-basvuru-formu.pdf", buildApplicationForm({ person, onlyFirstPage: true }), "Eksik sayfa."],
    ["07-tarih-hatali-basvuru-formu.pdf", buildApplicationForm({ person: { ...person, startDate: person.endDate, endDate: person.startDate } }), "Başlangıç bitişten sonra / sistemdeki tarihlerle uyuşmuyor."],
    ["08-bozuk-duzen-basvuru-formu.pdf", buildApplicationForm({ person, brokenLayout: true }), "Düzeni bozulmuş (ör. farklı ofis programında düzenlenmiş) form."],
    ["09-okunamayan-tarama.pdf", buildUnreadableScan(2), "OCR ile okunamayan tarama → 'Okunamadı' ve manuel inceleme."],
    ["10-dogru-sigorta-excel.xlsx", buildStudentExcel(excelBase), "Güncel şablon, eksiksiz."],
    ["11-yanlis-sablon-sigorta-excel.xlsx", buildStudentExcel(excelBase, { wrongTemplate: true }), "Güncel şablon kullanılmamış."],
    ["12-ek2-ucret-formu.pdf", buildFeeForm({ person, taxNumber: "1234567890", taxOffice: "Örnek Vergi Dairesi", employeeCount: "25", bankName: "Örnek Katılım Bankası", iban: fakeIban(99), wage: "Örnek ücret" }), "Başvuruyu 'ücretli' yaparsanız kullanılır."],
    ["13-staj-defteri.pdf", buildDiary({ person, startKey, pages: 20, seed: 5 }), "Sorunsuz 20 sayfalık defter."],
    ["14-staj-defteri-sorunlu.pdf", buildDiary({ person, startKey, pages: 20, unreadablePages: [7], emptyPages: [12], seed: 6 }), "7. sayfa okunamaz, 12. sayfa boş."],
    ["15-defter-sayfa-7-duzeltilmis.pdf", buildDiaryPage({ person, pageNo: 7, dateKey: startKey, text: "Kuluçkahanede yumurta sayımı ve su kalitesi ölçümlerine katıldım. Çözünmüş oksijen ve sıcaklık değerleri kayıt altına alındı." }), "Yalnızca reddedilen sayfayı yeniden yüklemek için."],
    ["16-sicil-fisi-tarama.pdf", buildSicilFisi({ person }), "Komisyonun taradığı sicil fişi örneği (öğrenci yüklemez)."],
  ];

  fs.mkdirSync(OUT, { recursive: true });
  const readme = ["# Sentetik senaryo dosyaları", "", `Öğrenci: ${person.fullName} (${person.studentNo}) – giriş: ${u.email} / Demo123!`, "", "Tüm dosyalar SENTETİKTİR; gerçek kişi veya firma bilgisi içermez.", ""];
  for (const [name, buf, note] of files) {
    fs.writeFileSync(path.join(OUT, name), await buf);
    readme.push(`- **${name}** – ${note}`);
    console.log("✓", name);
  }
  fs.writeFileSync(path.join(OUT, "README.md"), readme.join("\n") + "\n");
  console.log(`\n${files.length} dosya → ${OUT}`);
  await db.$disconnect();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
