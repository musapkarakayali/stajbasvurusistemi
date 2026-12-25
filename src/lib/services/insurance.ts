import { db, parseJson } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify } from "../notify";
import { sendEmail } from "../email";
import { fillTemplate, getSetting } from "../settings";
import { newKey, storage } from "../storage";
import { buildXlsx, type Row } from "./excel";
import { transition } from "./applications";
import { countWorkDays, formatTr, toKey } from "../calendar/engine";
import { loadCalendarContext } from "../calendar/service";
import { formatPhone } from "../validators";

/** Sigorta (staj bürosu) Excel'i. Danışman aktarımından tamamen ayrı bir süreçtir. */

const appInclude = { student: { include: { user: { include: { department: true } } } }, company: true, type: true } as const;

export async function eligibleForInsurance() {
  return db.internshipApplication.findMany({
    where: { status: "APPROVED", insuranceItem: null },
    include: appInclude,
    orderBy: { approvedAt: "asc" },
  });
}

type AppForRow = Awaited<ReturnType<typeof eligibleForInsurance>>[number];

export async function insuranceRows(apps: AppForRow[]): Promise<Row[]> {
  const ctx = await loadCalendarContext();
  return apps.map((a, i) => {
    const s = a.startDate ? toKey(a.startDate) : null;
    const e = a.endDate ? toKey(a.endDate) : null;
    const workDays = a.workDays ?? (s && e ? countWorkDays(s, e, ctx, a.includeSaturday).workDays : null);
    return {
      rowNo: i + 1,
      fullName: `${a.student.user.firstName} ${a.student.user.lastName}`,
      tcKimlikNo: a.student.tcKimlikNo,
      department: a.student.user.department?.name,
      studentNo: a.student.studentNo,
      studentPhone: a.student.user.phone ? formatPhone(a.student.user.phone) : "",
      birthDate: a.student.birthDate ? formatTr(a.student.birthDate) : "",
      saturday: a.includeSaturday ? "Dahil" : "Değil",
      startDate: s ? formatTr(s) : "",
      endDate: e ? formatTr(e) : "",
      workDays,
      email: a.student.user.email,
      internshipName: a.type?.name,
      companyName: a.company?.name,
      companyAddress: a.company?.address,
      employeeCount: a.company?.employeeCount,
      contactPhone: a.company?.contactPhone || a.company?.phone,
      taxNumber: a.isPaid ? a.company?.taxNumber : "",
      taxOffice: a.isPaid ? a.company?.taxOffice : "",
      bankName: a.isPaid ? a.bankName : "",
      iban: a.isPaid ? a.iban : "",
    };
  });
}

export async function createInsuranceBatch(appIds: string[], userId: string) {
  if (appIds.length === 0) throw new AppError("En az bir öğrenci seçiniz.");
  const apps = await db.internshipApplication.findMany({ where: { id: { in: appIds } }, include: { ...appInclude, insuranceItem: true } });
  const dup = apps.filter((a) => a.insuranceItem);
  if (dup.length) throw new AppError(`Şu öğrenciler zaten bir gönderim partisinde: ${dup.map((a) => a.student.studentNo).join(", ")}.`);
  const notApproved = apps.filter((a) => a.status !== "APPROVED");
  if (notApproved.length || apps.length !== appIds.length) throw new AppError("Yalnızca onaylanmış ve henüz gönderilmemiş başvurular seçilebilir.");

  const rows = await insuranceRows(apps);
  const columns = await getSetting("insurance.columns");
  const xlsx = await buildXlsx("Sigorta Girişi", columns, rows);
  const fileName = `staj-sigorta-${new Date().toISOString().slice(0, 10)}-${apps.length}-ogrenci.xlsx`;
  const key = newKey("exports/insurance", fileName);
  await storage.put(key, xlsx);
  const [recipient, subjectTpl, bodyTpl] = await Promise.all([getSetting("bureau.email"), getSetting("bureau.subject"), getSetting("bureau.body")]);
  const vars = { count: apps.length, date: formatTr(toKey(new Date())) };
  const file = await db.exportFile.create({ data: { kind: "INSURANCE_XLSX", storageKey: key, fileName, createdById: userId } });
  const batch = await db.insuranceExportBatch.create({
    data: {
      createdById: userId,
      recipient,
      subject: fillTemplate(subjectTpl, vars),
      body: fillTemplate(bodyTpl, vars),
      exportFileId: file.id,
      items: { create: apps.map((a, i) => ({ applicationId: a.id, rowData: JSON.stringify(rows[i]) })) },
    },
  });
  await audit(userId, "insurance.batchCreate", "InsuranceExportBatch", batch.id, { count: apps.length });
  return batch;
}

export async function sendInsuranceBatch(batchId: string, userId: string, edits?: { recipient?: string; subject?: string; body?: string }) {
  const batch = await db.insuranceExportBatch.findUnique({ where: { id: batchId }, include: { exportFile: true, items: { include: { application: { include: { student: true } } } } } });
  if (!batch) throw new AppError("Gönderim partisi bulunamadı", 404);
  if (!["DRAFT", "FAILED"].includes(batch.status)) throw new AppError("Bu parti zaten gönderildi.");
  const data = { recipient: edits?.recipient?.trim() || batch.recipient, subject: edits?.subject?.trim() || batch.subject, body: edits?.body ?? batch.body };
  const file = await storage.get(batch.exportFile!.storageKey);
  const claim = await db.insuranceExportBatch.updateMany({ where: { id: batch.id, status: batch.status, attempts: batch.attempts }, data: { status: "SENDING" } });
  if (!claim.count) throw new AppError("Parti başka bir işlemde güncellendi.");
  const res = await sendEmail(
    { to: data.recipient, subject: data.subject, text: data.body, attachments: [{ filename: batch.exportFile!.fileName, content: file }], relatedType: "InsuranceExportBatch", relatedId: batch.id },
    batch.attempts + 1,
  );
  await db.insuranceExportBatch.update({
    where: { id: batch.id },
    data: { ...data, status: res.status === "FAILED" ? "FAILED" : res.status, attempts: batch.attempts + 1, lastError: res.error ?? null, sentAt: res.status === "FAILED" ? null : new Date() },
  });
  await audit(userId, "insurance.batchSend", "InsuranceExportBatch", batch.id, { status: res.status, error: res.error });
  if (res.status === "FAILED") throw new AppError(`E-posta gönderilemedi: ${res.error}. Parti kaydedildi; "Yeniden dene" ile tekrar gönderebilirsiniz.`);
  for (const it of batch.items) {
    if (it.application.status !== "APPROVED") continue;
    await transition(it.applicationId, "SENT_TO_BUREAU", userId, `Sigorta partisi ile gönderildi (${res.status === "SIMULATED" ? "simülasyon" : "e-posta"})`, { insuranceSentAt: new Date() });
    if (res.status === "SIMULATED") await notify(it.application.student.userId, "SENT_TO_BUREAU", "Demo sigorta aktarımı", "Simülasyon tamamlandı. Staj bürosuna gerçek e-posta gönderilmedi.", `/ogrenci/basvuru/${it.applicationId}`);
    else await notify(it.application.student.userId, "SENT_TO_BUREAU", "Evrakınız staj bürosuna gönderildi", "Sigorta girişiniz için bilgileriniz fakülte staj bürosuna iletildi. İmzalı belgeniz yüklendiğinde bilgilendirileceksiniz.", `/ogrenci/basvuru/${it.applicationId}`);
  }
  return res;
}

export async function cancelInsuranceBatch(batchId: string, userId: string) {
  const batch = await db.insuranceExportBatch.findUniqueOrThrow({ where: { id: batchId } });
  if (!["DRAFT", "FAILED"].includes(batch.status)) throw new AppError("Gönderilmiş parti iptal edilemez.");
  await db.$transaction([db.insuranceExportBatch.update({ where: { id: batchId, status: batch.status }, data: { status: "CANCELLED" } }), db.insuranceExportItem.deleteMany({ where: { batchId } })]);
  await audit(userId, "insurance.batchCancel", "InsuranceExportBatch", batchId);
}

export function batchRows(items: { rowData: string }[]) {
  return items.map((i) => parseJson<Row>(i.rowData, {}));
}
