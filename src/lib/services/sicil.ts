import { db } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify } from "../notify";
import { newKey, storage, validateUpload } from "../storage";

/**
 * Staj sicil fişi dijital arşivi. Güncel süreçte fiş mühürlü zarfla ELDEN teslim edilir;
 * yetkili kişi taranmış halini buraya yükler. Öğrenci doğrudan yükleme yapmaz.
 * Saklama süresi kurum tarafından belirlenecektir; sistem kayıtları otomatik silmez.
 */
export async function archiveSicil(opts: {
  studentNo: string;
  applicationId?: string | null;
  physicalDeliveredAt: string;
  receivedByName?: string;
  note?: string;
  fileName: string;
  data: Buffer;
  userId: string;
}) {
  const student = await db.studentProfile.findUnique({ where: { studentNo: opts.studentNo.trim() }, include: { user: true, applications: { include: { company: true }, orderBy: { createdAt: "desc" } } } });
  if (!student) throw new AppError(`"${opts.studentNo}" numaralı öğrenci bulunamadı.`);
  const app = opts.applicationId ? student.applications.find((a) => a.id === opts.applicationId) : student.applications.find((a) => ["DIARY_REVIEW", "DIARY_REVISION", "INTERNSHIP_ACTIVE"].includes(a.status)) ?? student.applications[0];
  if (opts.applicationId && !app) throw new AppError("Seçilen başvuru bu öğrenciye ait değil.");
  if (app) {
    const exists = await db.personnelEvaluationForm.findUnique({ where: { applicationId: app.id } });
    if (exists) throw new AppError("Bu başvuru için sicil fişi zaten arşivlenmiş.");
  }
  const delivered = new Date(`${opts.physicalDeliveredAt}T00:00:00Z`);
  if (Number.isNaN(delivered.getTime())) throw new AppError("Fiziksel teslim tarihi geçersiz.");
  const mimeType = validateUpload(opts.fileName, opts.data, ".pdf,.jpg,.jpeg,.png", 15);

  const key = newKey(`sicil/${student.studentNo}`, opts.fileName);
  await storage.put(key, opts.data);
  const rec = await db.personnelEvaluationForm.create({
    data: {
      studentId: student.id,
      applicationId: app?.id ?? null,
      periodId: app?.periodId ?? null,
      companyName: app?.company?.name ?? "Belirtilmedi",
      storageKey: key,
      fileName: opts.fileName,
      mimeType,
      physicalDeliveredAt: delivered,
      receivedByName: opts.receivedByName?.trim() || null,
      uploadedById: opts.userId,


      note: opts.note?.trim() || null,
    },
  });
  await audit(opts.userId, "sicil.archive", "PersonnelEvaluationForm", rec.id, { studentNo: student.studentNo });
  await notify(student.userId, "SICIL_ARCHIVED", "Sicil fişiniz arşive eklendi", "Elden teslim ettiğiniz staj sicil fişi komisyon tarafından dijital arşive kaydedildi.", app ? `/ogrenci/basvuru/${app.id}` : "/ogrenci");
  return rec;
}
