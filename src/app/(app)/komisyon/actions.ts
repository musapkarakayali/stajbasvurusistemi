"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { fileFromForm } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { decideApplication, requestExtraDocument, uploadSignedAcceptance } from "@/lib/services/applications";
import { cancelInsuranceBatch, createInsuranceBatch, sendInsuranceBatch } from "@/lib/services/insurance";
import { approveAllPendingPages, approveInternship, finishDiaryReview, reviewDiaryPage } from "@/lib/services/diary";
import { archiveSicil } from "@/lib/services/sicil";
import { runAdvisorBatch, transferToAdvisors } from "@/lib/services/advisor";
import { reviewChatMessage } from "@/lib/chat/knowledge";

type R = Promise<ActionResult<unknown>>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function decideAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("application.review");
    const decision = str(f, "decision") as "APPROVED" | "REVISION_REQUESTED" | "REJECTED";
    if (!["APPROVED", "REVISION_REQUESTED", "REJECTED"].includes(decision)) throw new AppError("Geçersiz karar.");
    const revisionDocs = f
      .getAll("revisionDoc")
      .map(String)
      .map((documentId) => ({ documentId, comment: str(f, `comment_${documentId}`), page: Number(str(f, `page_${documentId}`)) || null }));
    await decideApplication({ appId: str(f, "appId"), reviewerId: user.id, decision, comment: str(f, "comment") || undefined, revisionDocs });
    return { ok: true as const, message: decision === "APPROVED" ? "Başvuru onaylandı; büroya gönderim listesine eklendi." : decision === "REJECTED" ? "Başvuru reddedildi ve öğrenci bilgilendirildi." : "Düzeltme talebi öğrenciye iletildi." };
  });
}

export async function uploadSignedAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("insurance.export");
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("İmzalı belge dosyasını seçiniz.");
    await uploadSignedAcceptance(str(f, "appId"), user.id, file.name, file.data);
  }, "İmzalı belge yüklendi; öğrenci bilgilendirildi.");
}

export async function extraRequestAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("application.review");
    await requestExtraDocument(str(f, "appId"), user.id, str(f, "title"), str(f, "reason"));
  }, "İstisnai belge talebi öğrenciye iletildi.");
}

export async function cancelExtraRequestAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("application.review");
    const r = await db.extraDocumentRequest.update({ where: { id: str(f, "requestId") }, data: { status: "CANCELLED" } });
    await audit(user.id, "application.extraCancel", "ExtraDocumentRequest", r.id);
  }, "Talep iptal edildi.");
}

export async function createInsuranceBatchAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("insurance.export");
    const batch = await createInsuranceBatch(f.getAll("appId").map(String), user.id);
    return { redirect: `/komisyon/sigorta/${batch.id}` };
  }, "Gönderim partisi oluşturuldu. Önizlemeyi kontrol edip gönderebilirsiniz.");
}

export async function sendInsuranceBatchAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("insurance.export");
    const res = await sendInsuranceBatch(str(f, "batchId"), user.id, { recipient: str(f, "recipient"), subject: str(f, "subject"), body: String(f.get("body") ?? "") });
    return {
      ok: true as const,
      message:
        res.status === "SIMULATED"
          ? "SMTP yapılandırılmadığı için e-posta GERÇEKTE GÖNDERİLMEDİ; simülasyon olarak kaydedildi (.eml dosyası oluşturuldu). Öğrencilerin durumu güncellendi."
          : "E-posta staj bürosuna gönderildi; öğrenciler bilgilendirildi.",
    };
  });
}

export async function cancelInsuranceBatchAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("insurance.export");
    await cancelInsuranceBatch(str(f, "batchId"), user.id);
    return { redirect: "/komisyon/sigorta" };
  }, "Parti iptal edildi; öğrenciler yeniden seçilebilir.");
}

export async function reviewDiaryPageAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("diary.review");
    const decision = str(f, "decision") as "APPROVED" | "REVISION_REQUESTED" | "UNREADABLE";
    await reviewDiaryPage(str(f, "pageId"), user.id, decision, str(f, "reason"));
  }, "Sayfa kararı kaydedildi.");
}

export async function approveAllPagesAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("diary.review");
    const n = await approveAllPendingPages(str(f, "diaryId"), user.id);
    return { ok: true as const, message: `${n} bekleyen sayfa onaylandı.` };
  });
}

export async function finishDiaryAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("diary.review");
    const criteria: Record<string, string> = {};
    for (const [k, v] of f.entries()) if (k.startsWith("criterion_") && v) criteria[k.slice(10)] = String(v);
    await finishDiaryReview(str(f, "diaryId"), user.id, criteria, str(f, "note") || undefined);
  }, "Defter incelemesi tamamlandı; öğrenci bilgilendirildi.");
}

export async function archiveSicilAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("sicil.manage");
    const file = await fileFromForm(f, "file");
    if (!file) throw new AppError("Taranmış sicil fişini seçiniz.");
    const rec = await archiveSicil({
      studentNo: str(f, "studentNo"),
      applicationId: str(f, "applicationId") || null,
      physicalDeliveredAt: str(f, "physicalDeliveredAt"),
      receivedByName: str(f, "receivedByName"),
      note: str(f, "note"),
      fileName: file.name,
      data: file.data,
      userId: user.id,
    });
    return { ok: true as const, message: "Sicil fişi arşive eklendi." };
  });
}

export async function approveInternshipAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("advisor.transfer");
    await approveInternship(str(f, "appId"), user.id);
  }, "Stajı onaylanmıştır. Öğrenci danışman aktarım listesine eklendi.");
}

export async function transferAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("advisor.transfer");
    const batch = await transferToAdvisors(f.getAll("appId").map(String), user.id);
    return { ok: true as const, message: `${batch.items.length} öğrenci danışman listesine aktarıldı. Dosyayı geçmiş bölümünden indirebilirsiniz.` };
  });
}

export async function retryAdvisorBatchAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("advisor.transfer");
    await runAdvisorBatch(str(f, "batchId"), user.id);
  }, "Aktarım yeniden denendi ve tamamlandı.");
}

export async function reviewChatAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("chat.review");
    const action = str(f, "action") as "answer" | "correct" | "approve" | "reject";
    if (!["answer", "correct", "approve", "reject"].includes(action)) throw new AppError("Geçersiz işlem.");
    await reviewChatMessage({ messageId: str(f, "messageId"), reviewerId: user.id, action, answer: str(f, "answer"), note: str(f, "note"), addToPool: str(f, "addToPool") === "1" });
  }, "İnceleme kaydedildi; öğrenci bilgilendirildi.");
}
