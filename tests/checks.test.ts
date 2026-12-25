import { describe, expect, it } from "vitest";
import { readPdf } from "../src/lib/analysis/pdf-reader";
import { readExcel } from "../src/lib/analysis/excel-reader";
import { runRule, summarize, type CheckInput, type RuleDef } from "../src/lib/analysis/checks";
import { DEFAULT_RULES } from "../src/lib/analysis/default-rules";
import { buildContext } from "../src/lib/calendar/engine";
import { buildApplicationForm, buildUnreadableScan, type AppFormOptions, type Person } from "../src/lib/fixtures/pdf";
import { buildStudentExcel, fakeTc } from "../src/lib/fixtures/scenario";

const person: Person = {
  fullName: "Test Öğrenci",
  studentNo: "230109999",
  tcKimlikNo: fakeTc(4242),
  phone: "0532 111 22 33",
  email: "test.ogrenci@ogr.demo.edu.tr",
  department: "Su Ürünleri Mühendisliği / 3",
  companyName: "Örnek Su Ürünleri A.Ş.",
  companyAddress: "Örnek Mah. Deniz Cad. No:1 Örnekşehir",
  companyPhone: "0232 111 22 33",
  startDate: "05.07.2027",
  endDate: "30.07.2027",
  workDays: "20",
  saturday: "Değil",
  supervisor: "Yetkili Mühendis",
  supervisorTitle: "Su Ürünleri Mühendisi",
};

const facts = { fullName: person.fullName, studentNo: person.studentNo, tcKimlikNo: person.tcKimlikNo, startDate: "2027-07-05", endDate: "2027-07-30", requiredWorkDays: 20, companyName: person.companyName };
const formVersions = { "SUF-STJ-F01": { current: "2026.1", known: ["2026.1", "2023.1"] }, "SUF-STJ-EK2": { current: "2026.1", known: ["2026.1"] } };
const calendar = buildContext([]);

const rulesFor = (docType: string): RuleDef[] => DEFAULT_RULES.filter((r) => r.docType === docType).map((r) => ({ ...r, params: r.params as Record<string, unknown> }));

async function checkForm(opts: Partial<AppFormOptions>, pdfBuf?: Buffer) {
  const buf = pdfBuf ?? (await buildApplicationForm({ person, ...opts }));
  const pdf = await readPdf(buf);
  const input: CheckInput = { fileName: "form.pdf", mimeType: "application/pdf", pdf, application: facts, formVersions, calendar, today: "2027-01-10" };
  const out = Object.fromEntries(rulesFor("APPLICATION_FORM").map((r) => [r.code, { ...runRule(r, input), severity: r.severity }]));
  return out;
}

const failing = (out: Record<string, { result: string }>) => Object.entries(out).filter(([, v]) => v.result !== "PASSED" && v.result !== "NOT_CHECKED").map(([k]) => k);

describe("başvuru formu ön kontrolü (sentetik PDF üzerinde)", () => {
  it("doğru form tüm kontrollerden geçer", async () => {
    const out = await checkForm({});
    expect(failing(out)).toEqual([]);
    expect(summarize(Object.values(out))).toBe("PASSED");
  });

  it("soluk kaşede birebir istenen öğrenci mesajı gösterilir", async () => {
    const out = await checkForm({ stamp: "faint" });
    expect(out.AF_STAMP_LEGIBLE.result).toBe("UNREADABLE");
    expect(out.AF_STAMP_LEGIBLE.message).toBe("Başvuru formunuzda firma kaşesi okunamamıştır. Lütfen belgeyi kontrol ederek tekrar yükleyiniz.");
  });

  it("eksik öğrenci imzası yakalanır", async () => {
    const out = await checkForm({ studentSignature: "none" });
    expect(failing(out)).toContain("AF_SIG_STUDENT");
  });

  it("eski form sürümü yakalanır", async () => {
    const out = await checkForm({ oldLayout: true, version: "2023.1" });
    expect(out.AF_VERSION.result).toBe("FAILED");
  });

  it("eksik sayfa 'Eksik' olarak işaretlenir, yüklenmiş sayılmaz", async () => {
    const out = await checkForm({ onlyFirstPage: true });
    expect(out.AF_PAGES.result).toBe("MISSING");
    expect(summarize(Object.values(out))).toBe("ISSUES");
  });

  it("ters tarihler yakalanır", async () => {
    const out = await checkForm({ person: { ...person, startDate: person.endDate, endDate: person.startDate } });
    expect(failing(out)).toEqual(expect.arrayContaining(["AF_DATES"]));
  });

  it("metin katmanı olmayan tarama 'Okunamadı' döner, başarılı sayılmaz", async () => {
    const out = await checkForm({}, await buildUnreadableScan(2));
    expect(out.AF_READABLE.result).toBe("UNREADABLE");
    expect(summarize(Object.values(out))).toBe("ISSUES");
  });
});

describe("sigorta Excel kontrolü", () => {
  const base = { ...person, birthDate: "10.03.2004", internshipName: "Staj I", isPaid: false };
  const run = async (buf: Buffer) => {
    const excel = await readExcel(buf);
    const input: CheckInput = { fileName: "x.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", excel, application: facts, formVersions, calendar };
    return rulesFor("INSURANCE_EXCEL").map((r) => ({ code: r.code, ...runRule(r, input), severity: r.severity }));
  };

  it("güncel şablon geçer, yanlış şablon reddedilir", async () => {
    const ok = await run(await buildStudentExcel(base));
    expect(summarize(ok)).toBe("PASSED");
    const wrong = await run(await buildStudentExcel(base, { wrongTemplate: true }));
    expect(summarize(wrong)).toBe("ISSUES");
  });
});

describe("kural motoru güvenliği", () => {
  it("tanımsız checker 'Kontrol edilemedi' döner, hata fırlatmaz", () => {
    const r = runRule({ code: "X", name: "X", checker: "does.not.exist", params: {}, severity: "ERROR" }, { fileName: "a", mimeType: "a", application: facts, formVersions });
    expect(r.result).toBe("NOT_CHECKED");
  });
});
