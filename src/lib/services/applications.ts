import { db } from "../db";
import { APP_STATUS_META, APP_TRANSITIONS, type AppStatus } from "../constants";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify, notifyRole } from "../notify";
import { newKey, sha256, storage, validateUpload } from "../storage";
import { PDFDocument } from "pdf-lib";

export const EDITABLE_STATUSES: AppStatus[] = ["DRAFT", "NEEDS_STUDENT_ACTION", "REVISION_REQUESTED"];

export async function transition(appId: string, to: AppStatus, actorId: string | null, note?: string, extra: Record<string, unknown> = {}) {
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: appId } });
  const from = app.status as AppStatus;
  if (from !== to && !APP_TRANSITIONS[from]?.includes(to)) {
    throw new AppError(`Geçersiz durum geçişi: "${APP_STATUS_META[from]?.label}" → "${APP_STATUS_META[to]?.label}"`);
  }
  const [updated] = await db.$transaction([
    db.internshipApplication.update({ where: { id: appId, status: from }, data: { status: to, ...extra } }),
    db.applicationStatusHistory.create({ data: { applicationId: appId, fromStatus: from, toStatus: to, actorId, note } }),
  ]);
  return updated;
}

export async function requiredDocTypes(isPaid: boolean) {
  const types = await db.documentType.findMany({ where: { uploadedBy: "STUDENT" }, orderBy: { sortOrder: "asc" } });
  return types.filter((t) => t.requiredFor === "ALL" || (t.requiredFor === "PAID" && isPaid));
}

export async function loadApplicationFull(appId: string) {
  return db.internshipApplication.findUnique({
    where: { id: appId },
    include: {
      student: { include: { user: true, advisor: true } },
      company: true,
      type: true,
      period: true,
      documents: {
        include: {
          type: true,
          versions: { orderBy: { versionNo: "desc" } },
          comments: { orderBy: { createdAt: "desc" } },
        },
      },
      reviews: { orderBy: { decidedAt: "desc" } },
      statusHistory: { orderBy: { createdAt: "desc" } },
      insuranceItem: { include: { batch: true } },
      diary: true,
      sicilFisi: true,
      advisorItem: { include: { batch: true } },
      extraRequests: { orderBy: { createdAt: "desc" } },
    },
  });
}

export type FullApplication = NonNullable<Awaited<ReturnType<typeof loadApplicationFull>>>;

/** Başvurunun eksiklerini ve tamamlanma yüzdesini hesaplar. Kesin eksikler gönderimi engeller. */
export async function completionOf(app: FullApplication) {
  const p = app.student;
  const infoChecks: [string, boolean][] = [
    ["Telefon", !!p.user.phone],
    ["T.C. kimlik no", !!p.tcKimlikNo],
    ["Doğum tarihi", !!p.birthDate],
    ["Sınıf", !!p.classYear],
    ["Staj türü", !!app.typeId],
    ["Firma adı", !!app.company?.name],
    ["Firma adresi", !!app.company?.address],
    ["Firma telefonu", !!app.company?.phone],
    ["Başlangıç tarihi", !!app.startDate],
    ["Bitiş tarihi", !!app.endDate],
  ];
  if (app.isPaid) {
    infoChecks.push(["Firma vergi numarası", !!app.company?.taxNumber], ["Banka adı", !!app.bankName], ["IBAN", !!app.iban]);
  }
  const req = await requiredDocTypes(app.isPaid);
  const docChecks: [string, boolean][] = req.map((t) => {
    const d = app.documents.find((x) => x.typeId === t.id && !x.label);
    return [t.name, !!d && d.currentVersionNo > 0];
  });
  const all = [...infoChecks, ...docChecks];
  const done = all.filter(([, ok]) => ok).length;
  return {
    percent: Math.round((done / all.length) * 100),
    missingInfo: infoChecks.filter(([, ok]) => !ok).map(([n]) => n),
    missingDocs: docChecks.filter(([, ok]) => !ok).map(([n]) => n),
    requiredTypes: req,
  };
}

export function currentVersion(doc: FullApplication["documents"][number]) {
  return doc.versions.find((v) => v.versionNo === doc.currentVersionNo) ?? null;
}

export async function uploadDocument(opts: { appId: string; typeCode: string; fileName: string; data: Buffer; userId: string; label?: string | null; byCommission?: boolean }) {
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: opts.appId }, include: { student: true } });
  if (!opts.byCommission && app.student.userId !== opts.userId) throw new AppError("Başvuru size ait değil.", 403);
  const type = await db.documentType.findUniqueOrThrow({ where: { code: opts.typeCode } });
  const status = app.status as AppStatus;
  let doc = await db.document.findFirst({ where: { applicationId: app.id, typeId: type.id, label: opts.label ?? null } });

  if (!opts.byCommission) {
    if (type.uploadedBy !== "STUDENT") throw new AppError("Bu belge türünü yalnızca komisyon yükleyebilir.", 403);
    const isExtra = type.code === "EXTRA";
    if (!isExtra && !EDITABLE_STATUSES.includes(status)) throw new AppError("Başvurunuz şu anda belge değişikliğine açık değil.");
    if (status === "REVISION_REQUESTED" && !isExtra && doc?.status !== "REVISION_REQUESTED" && doc) {
      throw new AppError("Bu aşamada yalnızca komisyonun yeniden yükleme istediği belgeleri değiştirebilirsiniz.");
    }
    if (type.code === "FEE_FORM" && !app.isPaid) throw new AppError("Ek-2 ücret formu yalnızca ücretli stajlar için yüklenir.");
  }

  const mimeType = validateUpload(opts.fileName, opts.data, type.accept, type.maxSizeMb);
  let pageCount: number | null = null;
  if (mimeType === "application/pdf") {
    try {
      pageCount = (await PDFDocument.load(opts.data)).getPageCount();
    } catch {
      throw new AppError("PDF dosyası açılamadı. Dosya bozuk veya parola korumalı olabilir.");
    }
  }
  const key = newKey(`applications/${app.id}`, opts.fileName);
  await storage.put(key, opts.data);

  if (!doc) doc = await db.document.create({ data: { applicationId: app.id, typeId: type.id, label: opts.label ?? null } });
  const versionNo = doc.currentVersionNo + 1;
  const version = await db.documentVersion.create({
    data: {
      documentId: doc.id,
      versionNo,
      storageKey: key,
      fileName: opts.fileName.slice(0, 180),
      mimeType,
      sizeBytes: opts.data.length,
      sha256: sha256(opts.data),
      pageCount,
      uploadedById: opts.userId,
      analysisStatus: "SKIPPED",
    },
  });
  await db.document.update({ where: { id: doc.id }, data: { currentVersionNo: versionNo, status: "UPLOADED" } });
  await audit(opts.userId, "document.upload", "Document", doc.id, { type: type.code, versionNo, fileName: opts.fileName });

  return { doc, version };
}

export async function submitApplication(appId: string, userId: string) {
  const app = await loadApplicationFull(appId);
  if (!app) throw new AppError("Başvuru bulunamadı", 404);
  if (app.student.userId !== userId) throw new AppError("Başvuru size ait değil.", 403);
  const status = app.status as AppStatus;
  if (!["DRAFT", "NEEDS_STUDENT_ACTION", "REVISION_REQUESTED"].includes(status)) throw new AppError("Başvuru bu aşamada gönderilemez.");
  const c = await completionOf(app);
  if (c.missingDocs.length) throw new AppError(`Zorunlu belgeler yüklenmeden başvuru gönderilemez: ${c.missingDocs.join(", ")}.`);
  if (c.missingInfo.length) throw new AppError(`Eksik bilgiler: ${c.missingInfo.join(", ")}.`);
  const pendingRevision = app.documents.filter((d) => d.status === "REVISION_REQUESTED");
  if (pendingRevision.length) throw new AppError(`Komisyonun yeniden yükleme istediği belgeler henüz güncellenmedi: ${pendingRevision.map((d) => d.type.name).join(", ")}.`);

  await transition(appId, "UNDER_REVIEW", userId, status === "REVISION_REQUESTED" ? "Düzeltmeler gönderildi" : "Başvuru komisyona iletildi", {
    submittedAt: new Date(),
    overrideAccepted: false,
    overrideNote: null,
    aiResult: null,
  });
  await notify(app.student.userId, "APPLICATION_SUBMITTED", "Başvurunuz alındı", "Belgeleriniz komisyon incelemesine iletildi.", `/ogrenci/basvuru/${appId}`);
  await notifyRole("COMMISSION", "NEW_SUBMISSION", "Yeni başvuru", `${app.student.studentNo} numaralı öğrencinin belgeleri inceleme bekliyor.`, `/komisyon/basvurular/${appId}`);
  await audit(userId, "application.submit", "InternshipApplication", appId);
}

export async function markReviewStarted(appId: string) {
  await db.internshipApplication.updateMany({ where: { id: appId, status: "UNDER_REVIEW", reviewStartedAt: null }, data: { reviewStartedAt: new Date() } });
}

export async function decideApplication(opts: {
  appId: string;
  reviewerId: string;
  decision: "APPROVED" | "REVISION_REQUESTED" | "REJECTED";
  comment?: string;
  revisionDocs?: { documentId: string; comment: string; page?: number | null }[];
}) {
  const app = await loadApplicationFull(opts.appId);
  if (!app) throw new AppError("Başvuru bulunamadı", 404);
  if (app.status !== "UNDER_REVIEW" && !(opts.decision === "REVISION_REQUESTED" && app.status === "APPROVED")) {
    throw new AppError("Bu başvuru şu anda karar verilebilir durumda değil.");
  }
  if (opts.decision === "APPROVED") {
    const check = await completionOf(app);
    if (check.missingDocs.length || check.missingInfo.length) throw new AppError("Eksik bilgi veya belge var. Düzeltme isteyin.");
    for (const type of check.requiredTypes) {
      const doc = app.documents.find(d=>d.typeId===type.id && !d.label);
      const version = doc && currentVersion(doc);
      if (!version || doc.status === "REVISION_REQUESTED" || !(await storage.exists(version.storageKey))) {
        throw new AppError(type.name + " için güncel belgeye erişilemiyor. Düzeltme isteyin.");
      }
    }
  }
  const started = app.reviewStartedAt ?? app.submittedAt;
  const durationSec = started ? Math.round((Date.now() - started.getTime()) / 1000) : null;
  const link = `/ogrenci/basvuru/${app.id}`;

  if (opts.decision === "REVISION_REQUESTED" && !opts.revisionDocs?.length) throw new AppError("Düzeltme istenecek en az bir belge seçiniz.");
  if (opts.decision === "REJECTED" && !opts.comment?.trim()) throw new AppError("Ret kararı için gerekçe yazılmalıdır.");

  const revisions = opts.decision === "REVISION_REQUESTED" ? opts.revisionDocs!.map(r => {
    const doc = app.documents.find(d => d.id === r.documentId && d.type.uploadedBy === "STUDENT" && d.type.code !== "EXTRA");
    if (!doc) throw new AppError("Düzeltme için bu başvuruya ait öğrenci belgesi seçin.");
    if (!r.comment.trim() && !opts.comment?.trim()) throw new AppError(doc.type.name + " için düzeltme gerekçesi yazın veya genel not girin.");
    const version = currentVersion(doc);
    if (r.page != null && (!Number.isInteger(r.page) || r.page < 1 || (version?.pageCount && r.page > version.pageCount))) throw new AppError("Belge sayfa numarası geçersiz.");
    return { doc, version, ...r };
  }) : [];
  const names = revisions.map(r => r.doc.type.name);
  const note = opts.comment || (names.length ? `Düzeltme istendi: ${names.join(", ")}` : "Komisyon onayı");
  await db.$transaction(async tx => {
    const claimed = await tx.internshipApplication.updateMany({
      where: { id: app.id, status: app.status, insuranceItem: null },
      data: { status: opts.decision, reviewStartedAt: null, approvedAt: opts.decision === "APPROVED" ? new Date() : null }
    });
    if (!claimed.count) throw new AppError("Başvuru durumu değişti veya sigorta partisine eklendi. Sayfayı yenileyin.");
    const review = await tx.applicationReview.create({
      data: { applicationId: app.id, reviewerId: opts.reviewerId, decision: opts.decision, comment: opts.comment, startedAt: started, durationSec },
    });
    if (opts.decision !== "REJECTED") await tx.document.updateMany({ where: { applicationId: app.id }, data: { status: "ACCEPTED" } });
    for (const r of revisions) {
      await tx.document.update({ where: { id: r.doc.id }, data: { status: "REVISION_REQUESTED" } });
      await tx.reviewComment.create({ data: { reviewId: review.id, documentId: r.doc.id, versionId: r.version?.id, authorId: opts.reviewerId, comment: r.comment || opts.comment || "Düzeltme gerekli", page: r.page ?? null } });
    }
    await tx.applicationStatusHistory.create({ data: { applicationId: app.id, fromStatus: app.status, toStatus: opts.decision, actorId: opts.reviewerId, note } });
  });

  if (opts.decision === "APPROVED") {
    await notify(app.student.userId, "APPLICATION_APPROVED", "Başvurunuz onaylandı", "Staj başvurunuz komisyon tarafından onaylandı. Sigorta işlemleri için staj bürosuna gönderilecektir.", link);
  } else if (opts.decision === "REVISION_REQUESTED") {
    await notify(
      app.student.userId,
      "REUPLOAD_REQUESTED",
      "Belge düzeltmesi istendi",
      `Komisyon şu belgelerin yeniden yüklenmesini istedi: ${names.join(", ")}.${opts.comment ? ` Not: ${opts.comment}` : ""} Diğer belgeleriniz kabul edildi; yalnızca bu belgeleri yüklemeniz yeterlidir.`,
      link,
    );
  } else {
    await notify(app.student.userId, "APPLICATION_REJECTED", "Başvurunuz reddedildi", `Gerekçe: ${opts.comment}`, link);
  }
  await audit(opts.reviewerId, `application.${opts.decision.toLowerCase()}`, "InternshipApplication", app.id, { comment: opts.comment, docs: opts.revisionDocs?.length });
}

export async function uploadSignedAcceptance(appId: string, userId: string, fileName: string, data: Buffer) {
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: appId }, include: { student: true } });
  if (app.status !== "SENT_TO_BUREAU" && app.status !== "INTERNSHIP_ACTIVE") throw new AppError("İmzalı belge yalnızca staj bürosuna gönderilmiş başvurulara eklenebilir.");
  await uploadDocument({ appId, typeCode: "SIGNED_ACCEPTANCE", fileName, data, userId, byCommission: true });
  if (app.status === "SENT_TO_BUREAU") await transition(appId, "INTERNSHIP_ACTIVE", userId, "İmzalı staj kabul belgesi yüklendi");
  await notify(
    app.student.userId,
    "SIGNED_DOC_UPLOADED",
    "İmzalı belgeniz hazır",
    "Fakülte onaylı staj kabul belgeniz sisteme eklendi; panelinizden indirip firmanıza gösterebilirsiniz. Hatırlatma: Staja başlamadan önce SGK işe giriş bildirgenizi e-Devlet üzerinden kontrol ediniz.",
    `/ogrenci/basvuru/${appId}`,
  );
}

export async function requestExtraDocument(appId: string, userId: string, title: string, reason: string) {
  if (title.trim().length < 3 || reason.trim().length < 10) throw new AppError("Belge adı ve gerekçe girilmelidir (gerekçe en az 10 karakter).");
  const app = await db.internshipApplication.findUniqueOrThrow({ where: { id: appId }, include: { student: true } });
  const r = await db.extraDocumentRequest.create({ data: { applicationId: appId, requestedById: userId, title: title.trim(), reason: reason.trim() } });
  await notify(app.student.userId, "EXTRA_DOC_REQUESTED", "İstisnai belge talebi", `Komisyon başvurunuz için ek belge istedi: "${title}". Gerekçe: ${reason}`, `/ogrenci/basvuru/${appId}`);
  await audit(userId, "application.extraRequest", "InternshipApplication", appId, { title });
  return r;
}
