import { db } from "../db";
import { AppError } from "../errors";
import { audit } from "../audit";
import { notify } from "../notify";
import { termString } from "./text";

/** Bilgi belgesini "Madde N" başlıklarına veya paragraflara göre parçalara ayırır. */
export function chunkText(content: string): { ref: string | null; content: string }[] {
  const blocks = content.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return blocks.map((b) => {
    const m = b.match(/^((?:Madde|MADDE|Md\.)\s*\d+[a-zA-Z]?|Soru\s*\d*)\s*[–\-:.]\s*/);
    if (m) return { ref: m[1].replace(/\s+/g, " "), content: b.slice(m[0].length).trim() };
    const head = b.match(/^#+\s*(.+)\n([\s\S]+)$/);
    if (head) return { ref: head[1].trim(), content: head[2].trim() };
    return { ref: null, content: b };
  });
}

export async function reindexKnowledgeDocument(docId: string) {
  const doc = await db.knowledgeDocument.findUniqueOrThrow({ where: { id: docId } });
  const chunks = chunkText(doc.content);
  await db.$transaction([
    db.knowledgeChunk.deleteMany({ where: { documentId: docId } }),
    db.knowledgeChunk.createMany({ data: chunks.map((c) => ({ documentId: docId, ref: c.ref, content: c.content, terms: termString(`${doc.title} ${c.ref ?? ""} ${c.content}`) })) }),
  ]);
  return chunks.length;
}

/**
 * Komisyonun chatbot yanıtlarını incelemesi.
 * - answer : cevapsız soruya yeni yanıt   → "Sorunuz cevaplanmıştır."
 * - correct: otomatik yanıtı düzeltme      → "Sorunuz cevaplanmıştır."
 * - approve: otomatik yanıtı doğrulama     → "Size verilen yanıt doğrudur."
 * - reject : yanıtı geçersiz sayma
 * Bilgi havuzuna ekleme yalnızca yetkili açıkça işaretlerse yapılır.
 */
export async function reviewChatMessage(opts: { messageId: string; reviewerId: string; action: "answer" | "correct" | "approve" | "reject"; answer?: string; note?: string; addToPool?: boolean }) {
  const msg = await db.chatMessage.findUnique({ where: { id: opts.messageId }, include: { conversation: true } });
  if (!msg || msg.role !== "ASSISTANT") throw new AppError("Mesaj bulunamadı", 404);
  const studentId = msg.conversation.userId;
  const answer = opts.answer?.trim();
  if ((opts.action === "answer" || opts.action === "correct") && (!answer || answer.length < 5)) throw new AppError("Yanıt metni yazınız.");
  if (opts.action === "approve" && msg.outcome !== "ANSWERED" && msg.outcome !== "CALENDAR") throw new AppError("Yalnızca otomatik verilmiş bir yanıt onaylanabilir.");

  const statusMap = { answer: "ANSWERED", correct: "CORRECTED", approve: "APPROVED", reject: "REJECTED" } as const;
  await db.chatMessage.update({
    where: { id: msg.id },
    data: { reviewStatus: statusMap[opts.action], reviewedById: opts.reviewerId, reviewedAt: new Date(), staffAnswer: answer ?? msg.staffAnswer, reviewNote: opts.note?.trim() || null },
  });

  if (opts.addToPool && opts.action !== "reject" && msg.question) {
    const finalAnswer = opts.action === "approve" ? msg.content : answer!;
    await db.approvedAnswer.create({ data: { question: msg.question, answer: finalAnswer, terms: termString(`${msg.question} ${finalAnswer}`), approvedById: opts.reviewerId, sourceMessageId: msg.id } });
  }

  if (opts.action === "answer" || opts.action === "correct") {
    await notify(studentId, "CHAT_ANSWERED", "Sorunuz cevaplanmıştır.", `"${msg.question?.slice(0, 120)}" sorunuza staj komisyonu yanıt verdi.`, `/ogrenci?chat=1&conversation=${msg.conversationId}`);
  } else if (opts.action === "approve") {
    await notify(studentId, "CHAT_VERIFIED", "Size verilen yanıt doğrudur.", `"${msg.question?.slice(0, 120)}" sorunuza verilen yanıt staj komisyonu tarafından doğrulandı.`, `/ogrenci?chat=1&conversation=${msg.conversationId}`);
  }
  await audit(opts.reviewerId, `chat.${opts.action}`, "ChatMessage", msg.id, { addToPool: !!opts.addToPool });
}
