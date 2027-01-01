import { faqIntent } from "./faq-intent";
import { normalizeTr } from "../validators";
import { db } from "../db";
import { getSetting } from "../settings";
import { loadCalendarContext } from "../calendar/service";
import { formatTr } from "../calendar/engine";
import { llmComplete, llmStatus } from "../llm";
import { notifyRole } from "../notify";
import { answerCalendarQuestion } from "./calendar-intent";
import { bm25, isDomainQuestion, terms } from "./text";

export const OUT_OF_SCOPE_MSG = "Bu konu staj süreçleri kapsamında değildir. Yalnızca stajla ilgili sorularınızı yanıtlayabilirim.";
export const NO_ANSWER_MSG = "Bu sorunun mevcut staj yönergelerinde doğrulanmış bir cevabını bulamadım. Sorunuzu staj komisyonuna ilettim.";

export type ChatSource = { title: string; ref?: string | null; date?: string | null; url?: string | null; kind: string };
export type ChatReply = { content: string; outcome: "ANSWERED" | "OUT_OF_SCOPE" | "NO_ANSWER" | "CALENDAR"; sources: ChatSource[]; confidence: number };

/**
 * Akıllı staj asistanı – RAG akışı:
 * 1) Tarih/takvim sorusu mu? → deterministik takvim motoru
 * 2) Komisyon onaylı yanıtlarda ara (en güvenilir kaynak)
 * 3) Bilgi havuzu parçalarında (yönerge, kural, duyuru) ara
 * 4) Yeterli kaynak yoksa uydurmak yerine komisyona ilet
 */
export async function generateReply(question: string): Promise<ChatReply> {
  const q = question.trim();
  const qTerms = terms(q);
  const minCoverage = Number(await getSetting("ai.chatMinScore")) || 0.5;

  // A weekly eligibility question can look like a calendar query.
  // Match the full question without removing numbers or negations.
  const normalize = (value: string) => normalizeTr(value).replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const key = normalize(q);
  const titles = await db.knowledgeDocument.findMany({
    where: { kind: "FAQ", isPlaceholder: false },
    select: { id: true, title: true, isActive: true },
    orderBy: { isActive: "desc" },
  });
  const intent = faqIntent(q);
  const faq = titles.find(item => key && normalize(item.title) === key)
    ?? (intent && titles.find(item => item.id === "civa-sss-" + intent));
  if (faq || intent) {
    const answers = await db.approvedAnswer.findMany({ where: { isActive: true }, orderBy: { updatedAt: "desc" } });
    const exact = answers.find(item => normalize(item.question) === key)
      ?? (intent && answers.find(item => faqIntent(item.question) === intent));
    if (exact) return {
      content: exact.answer, outcome: "ANSWERED", confidence: 1,
      sources: [{ title: "Staj komisyonu onaylı yanıt", ref: exact.question, date: formatTr(exact.updatedAt), kind: "APPROVED_ANSWER" }],
    };
    if (!faq) return { content: NO_ANSWER_MSG, outcome: "NO_ANSWER", sources: [], confidence: 0 };
    const doc = await db.knowledgeDocument.findFirst({
      where: { id: faq.id, isActive: true, isPlaceholder: false, kind: "FAQ" },
    });
    if (!doc) return { content: NO_ANSWER_MSG, outcome: "NO_ANSWER", sources: [], confidence: 0 };
    return {
      content: doc.content, outcome: "ANSWERED", confidence: 1,
      sources: [{ title: doc.title, url: doc.sourceUrl, date: formatTr(doc.effectiveDate ?? doc.updatedAt), kind: doc.kind }],
    };
  }

  const ctx = await loadCalendarContext();
  const events = await db.calendarEvent.findMany();
  const cal = answerCalendarQuestion(q, ctx, events);
  if (cal) return { content: cal, outcome: "CALENDAR", sources: [{ title: "Akademik takvim ve tatil kayıtları (deterministik hesaplama)", kind: "CALENDAR" }], confidence: 1 };

  const [approved, chunks] = await Promise.all([
    db.approvedAnswer.findMany({ where: { isActive: true } }),
    db.knowledgeChunk.findMany({ where: { document: { isActive: true, isPlaceholder: false } }, include: { document: true } }),
  ]);
  const domain = isDomainQuestion(q);

  const aRank = bm25(qTerms, approved.filter(a => !faqIntent(a.question)).map((a) => ({ id: a.id, terms: a.terms.split(" ") })));
  const topA = aRank[0];
  if (topA && topA.coverage >= Math.max(minCoverage, 0.6)) {
    const a = approved.find((x) => x.id === topA.id)!;
    return {
      content: a.answer,
      outcome: "ANSWERED",
      sources: [{ title: "Staj komisyonu onaylı yanıt", ref: `Soru: "${a.question}"`, date: formatTr(a.updatedAt), kind: "APPROVED_ANSWER" }],
      confidence: Math.min(1, topA.coverage),
    };
  }

  const cRank = bm25(qTerms, chunks.map((c) => ({ id: c.id, terms: c.terms.split(" ") })));
  const best = cRank[0]?.coverage ?? 0;
  const good = cRank.filter((r) => r.coverage >= minCoverage && r.coverage >= best - 0.1).slice(0, 2);
  if (!domain && good.length === 0) return { content: OUT_OF_SCOPE_MSG, outcome: "OUT_OF_SCOPE", sources: [], confidence: 0 };
  if (good.length === 0) return { content: NO_ANSWER_MSG, outcome: "NO_ANSWER", sources: [], confidence: best };

  const used = good.map((g) => chunks.find((c) => c.id === g.id)!);
  const sources: ChatSource[] = used.map((c) => ({
    title: c.document.title,
    ref: c.ref,
    date: c.document.effectiveDate ? formatTr(c.document.effectiveDate) : formatTr(c.document.updatedAt),
    url: c.document.sourceUrl,
    kind: c.document.kind,
  }));

  let content = used.map((c) => (c.ref ? `${c.ref}: ${c.content}` : c.content)).join("\n\n");
  if (llmStatus().enabled) {
    const llm = await llmComplete(
      "Staj komisyonu asistanısın. YALNIZCA verilen kaynak metinlere dayanarak Türkçe, kısa ve net yanıt ver. Kaynakta olmayan hiçbir bilgiyi ekleme. Kaynak yetersizse sadece 'KAYNAK_YETERSIZ' yaz.",
      `Kaynaklar:\n${used.map((c, i) => `[${i + 1}] ${c.document.title} ${c.ref ?? ""}: ${c.content}`).join("\n")}\n\nSoru: ${q}`,
    );
    if (llm && !llm.includes("KAYNAK_YETERSIZ")) content = llm;
    else if (llm) return { content: NO_ANSWER_MSG, outcome: "NO_ANSWER", sources: [], confidence: good[0].coverage };
  }
  return { content, outcome: "ANSWERED", sources, confidence: Math.min(1, good[0].coverage) };
}

export async function askQuestion(userId: string, question: string, conversationId?: string | null) {
  const q = question.trim().slice(0, 1000);
  let conv = conversationId ? await db.chatConversation.findFirst({ where: { id: conversationId, userId } }) : null;
  if (!conv) conv = await db.chatConversation.create({ data: { userId } });
  await db.chatMessage.create({ data: { conversationId: conv.id, role: "USER", content: q } });
  const reply = await generateReply(q);
  const msg = await db.chatMessage.create({
    data: {
      conversationId: conv.id,
      role: "ASSISTANT",
      content: reply.content,
      question: q,
      outcome: reply.outcome,
      sources: JSON.stringify(reply.sources),
      confidence: reply.confidence,
      reviewStatus: reply.outcome === "NO_ANSWER" ? "PENDING" : "NONE",
    },
  });
  if (reply.outcome === "NO_ANSWER") {
    await notifyRole("COMMISSION", "CHAT_ESCALATED", "Chatbot sorusu yanıt bekliyor", `"${q.slice(0, 140)}"`, "/komisyon/chatbot");
  }
  return { conversationId: conv.id, message: msg };
}
