import { PDFDocument } from "pdf-lib";
import { db } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify, notifyRole } from "../notify";
import { newKey, storage, validateUpload } from "../storage";
import { transition } from "./applications";

/** Staj defterini öğrenci yükler (güncel karar). Defter sayfalara bölünür ve her sayfa ayrı sürümlenir. */
export async function uploadDiary(appId: string, userId: string, fileName: string, data: Buffer) {
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: appId }, include: { student: { include: { user: true } }, diary: true } });
  if (app.student.userId !== userId) throw new AppError("Başvuru size ait değil.", 403);
  if (app.status !== "INTERNSHIP_ACTIVE") throw new AppError("Staj defteri, imzalı belgesi yüklenmiş ve stajı devam eden başvurular için yüklenebilir.");
  if (app.diary) throw new AppError("Bu başvuru için defter zaten yüklendi. Düzeltmeler sayfa bazında yapılır.");
  validateUpload(fileName, data, ".pdf", 60);
  const src = await PDFDocument.load(data).catch(() => {
    throw new AppError("PDF dosyası açılamadı.");
  });
  const count = src.getPageCount();
  if (count < 1 || count > 200) throw new AppError("Defter 1–200 sayfa arasında olmalıdır.");
  const originalKey = newKey(`diaries/${app.id}`, fileName);
  await storage.put(originalKey, data);
  const pages = [];
  for (let i = 0; i < count; i++) {
    const single = await PDFDocument.create();
    const [pg] = await single.copyPages(src, [i]);
    single.addPage(pg);
    const key = newKey(`diaries/${app.id}/pages`, `sayfa-${i + 1}.pdf`);
    await storage.put(key, Buffer.from(await single.save()));
    pages.push({ pageNo: i + 1, versions: { create: { versionNo: 1, storageKey: key } } });
  }
  const [diary] = await db.$transaction([
    db.internshipDiary.create({ data: { applicationId: app.id, originalKey, fileName, pageCount: count, status: "IN_REVIEW", aiStatus: "SKIPPED", pages: { create: pages } } }),
    db.internshipApplication.update({ where: { id: app.id, status: "INTERNSHIP_ACTIVE" }, data: { status: "DIARY_REVIEW" } }),
    db.applicationStatusHistory.create({ data: { applicationId: app.id, fromStatus: app.status, toStatus: "DIARY_REVIEW", actorId: userId, note: `Staj defteri yüklendi (${count} sayfa)` } }),
  ]);
  await audit(userId, "diary.upload", "InternshipDiary", diary.id, { pages: count });
  await notify(app.student.userId, "DIARY_UPLOADED", "Staj defteriniz yüklendi", `${count} sayfalık defteriniz komisyona iletildi.`, `/ogrenci/defter/${app.id}`);
  await notifyRole("COMMISSION", "DIARY_UPLOADED", "Yeni staj defteri", `${app.student.user.firstName} ${app.student.user.lastName} (${app.student.studentNo}) defterini yükledi.`, `/komisyon/defterler/${diary.id}`);
  return diary;
}

export async function reviewDiaryPage(pageId: string, reviewerId: string, decision: "APPROVED" | "REVISION_REQUESTED" | "UNREADABLE", reason?: string) {
  const page = await db.diaryPage.findUniqueOrThrow({ where: { id: pageId }, include: { diary: true } });
  if (!["IN_REVIEW", "ANALYZING"].includes(page.diary.status)) throw new AppError("Defter şu anda incelemeye açık değil.");
  if (decision !== "APPROVED" && !reason?.trim()) throw new AppError("Ret / düzeltme için gerekçe yazınız.");
  await db.$transaction([
    db.diaryPage.update({ where: { id: pageId }, data: { status: decision } }),
    db.diaryReview.create({ data: { pageId, versionNo: page.currentVersionNo, reviewerId, decision, reason: reason?.trim() || null } }),
  ]);
}

export async function approveAllPendingPages(diaryId: string, reviewerId: string) {
  const pages = await db.diaryPage.findMany({ where: { diaryId, status: "PENDING" } });
  for (const p of pages) await reviewDiaryPage(p.id, reviewerId, "APPROVED");
  return pages.length;
}

export async function finishDiaryReview(diaryId: string, reviewerId: string, criteria: Record<string, string>, note?: string) {
  const diary = await db.internshipDiary.findUniqueOrThrow({
    where: { id: diaryId },
    include: { pages: { include: { reviews: { orderBy: { createdAt: "desc" }, take: 1 } }, orderBy: { pageNo: "asc" } }, application: { include: { student: true } } },
  });
  if (diary.status !== "IN_REVIEW") throw new AppError("Defter inceleme aşamasında değil.");
  const pending = diary.pages.filter((p) => p.status === "PENDING");
  if (pending.length) throw new AppError(`Karar verilmemiş sayfalar var: ${pending.map((p) => p.pageNo).join(", ")}.`);
  const flagged = diary.pages.filter((p) => p.status === "REVISION_REQUESTED" || p.status === "UNREADABLE");
  const link = `/ogrenci/defter/${diary.applicationId}`;
  if (flagged.length) {
    await db.internshipDiary.update({ where: { id: diaryId }, data: { status: "REVISION_REQUESTED", criteria: JSON.stringify(criteria), finalNote: note, reviewedAt: new Date() } });
    await transition(diary.applicationId, "DIARY_REVISION", reviewerId, `Sayfa düzeltmesi istendi: ${flagged.map((p) => p.pageNo).join(", ")}`);
    const detail = flagged.map((p) => `Sayfa ${p.pageNo}: ${p.reviews[0]?.reason ?? "düzeltme gerekli"}`).join("\n");
    await notify(diary.application.student.userId, "DIARY_PAGE_REVISION", "Defterinizde düzeltme istendi", `Yalnızca aşağıdaki sayfaları yeniden yüklemeniz yeterlidir:\n${detail}`, link);
  } else {
    await db.internshipDiary.update({ where: { id: diaryId }, data: { status: "APPROVED", criteria: JSON.stringify(criteria), finalNote: note, reviewedAt: new Date() } });
    await notify(diary.application.student.userId, "DIARY_REVIEWED", "Defter incelemesi tamamlandı", "Staj defterinizin tüm sayfaları onaylandı.", link);
  }
  await audit(reviewerId, "diary.finishReview", "InternshipDiary", diaryId, { flagged: flagged.map((p) => p.pageNo) });
}

export async function reuploadDiaryPage(pageId: string, userId: string, studentProfileId: string, fileName: string, data: Buffer) {
  const page = await db.diaryPage.findUniqueOrThrow({ where: { id: pageId }, include: { diary: { include: { application: true } } } });
  if (page.diary.application.studentId !== studentProfileId) throw new AppError("Bu sayfaya erişim yetkiniz yok.", 403);
  if (page.diary.status !== "REVISION_REQUESTED") throw new AppError("Defteriniz şu anda düzeltmeye açık değil.");
  if (!["REVISION_REQUESTED", "UNREADABLE"].includes(page.status)) throw new AppError("Yalnızca komisyonun düzeltme istediği sayfalar yeniden yüklenebilir.");
  validateUpload(fileName, data, ".pdf", 15);
  const src = await PDFDocument.load(data).catch(() => { throw new AppError("PDF açılamadı."); });
  if (src.getPageCount() !== 1) throw new AppError("Düzeltme için yalnızca ilgili sayfayı tek sayfalık PDF olarak yükleyiniz.");
  const single = await PDFDocument.create();
  const [pg] = await single.copyPages(src, [0]);
  single.addPage(pg);
  const key = newKey(`diaries/${page.diary.applicationId}/pages`, `sayfa-${page.pageNo}-v${page.currentVersionNo + 1}.pdf`);
  await storage.put(key, Buffer.from(await single.save()));
  const version = await db.diaryPageVersion.create({ data: { pageId, versionNo: page.currentVersionNo + 1, storageKey: key } });
  await db.diaryPage.update({ where: { id: pageId }, data: { currentVersionNo: version.versionNo, status: "PENDING" } });
  await audit(userId, "diary.reuploadPage", "DiaryPage", pageId, { versionNo: version.versionNo });


  const remaining = await db.diaryPage.count({ where: { diaryId: page.diaryId, status: { in: ["REVISION_REQUESTED", "UNREADABLE"] } } });
  if (remaining === 0) {
    await db.internshipDiary.update({ where: { id: page.diaryId }, data: { status: "IN_REVIEW" } });
    await transition(page.diary.applicationId, "DIARY_REVIEW", userId, "Düzeltilen defter sayfaları yüklendi");
    await notifyRole("COMMISSION", "DIARY_UPLOADED", "Düzeltilmiş defter sayfaları", `Başvuru ${page.diary.applicationId.slice(-6)} için düzeltilen sayfalar yeniden incelemeye hazır.`, `/komisyon/defterler/${page.diaryId}`);
  }
  return { remaining };
}

export async function approveInternship(appId: string, userId: string) {
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: appId }, include: { diary: true, sicilFisi: true, student: true } });
  if (app.status !== "DIARY_REVIEW") throw new AppError("Staj onayı için başvurunun defter inceleme aşamasında olması gerekir.");
  if (app.diary?.status !== "APPROVED") throw new AppError("Staj onayından önce defterin tüm sayfaları onaylanmalıdır.");
  if (!app.sicilFisi) throw new AppError("Staj onayından önce sicil fişi arşive eklenmelidir (elden teslim edilen fişin taranmış hali).");
  await transition(appId, "INTERNSHIP_APPROVED", userId, "Stajı onaylanmıştır");
  await audit(userId, "internship.approve", "InternshipApplication", appId);
  await notify(app.student.userId, "INTERNSHIP_APPROVED", "Stajınız onaylandı", "Staj defteriniz ve sicil fişiniz incelendi; stajınız komisyon tarafından onaylandı.", `/ogrenci/basvuru/${appId}`);
}
