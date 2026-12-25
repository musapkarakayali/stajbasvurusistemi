import type { Prisma } from "@prisma/client";
import { BookOpenCheck, CheckCircle2, MessageSquareReply, PencilLine, XCircle } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db, parseJson } from "@/lib/db";
import { Alert, Badge, Card, EmptyState, Field, PageHeader, Tabs, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import type { ChatSource } from "@/lib/chat/engine";
import { fmtDateTime } from "@/lib/format";
import { reviewChatAction } from "../actions";

export const metadata = { title: "Chatbot soruları" };

const TABS = [
  { key: "PENDING", label: "Cevap bekleyen" },
  { key: "AUTO", label: "Otomatik yanıtlar (doğrulanmamış)" },
  { key: "DONE", label: "İncelenenler" },
  { key: "OUT", label: "Kapsam dışı" },
];

const REVIEW_LABEL: Record<string, { label: string; tone: "green" | "amber" | "red" | "blue" | "gray" | "violet" }> = {
  PENDING: { label: "Yanıt bekliyor", tone: "amber" },
  APPROVED: { label: "Doğrulandı", tone: "green" },
  CORRECTED: { label: "Düzeltildi", tone: "violet" },
  ANSWERED: { label: "Komisyon yanıtladı", tone: "blue" },
  REJECTED: { label: "Geçersiz sayıldı", tone: "red" },
  NONE: { label: "İncelenmedi", tone: "gray" },
};

function PoolCheckbox() {
  return (
    <label className="flex items-start gap-2 rounded-lg bg-slate-50 p-2.5 text-sm text-slate-700">
      <input type="checkbox" name="addToPool" value="1" className="mt-0.5" />
      <span>
        Bu soru-cevabı <strong>onaylı bilgi havuzuna ekle</strong>. Benzer sorular gelecekte bu yanıtla cevaplanır. Yalnızca yetkili kişi açıkça işaretlediğinde eklenir.
      </span>
    </label>
  );
}

export default async function ChatReview({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  await requirePageUser(["COMMISSION"]);
  const { durum = "PENDING" } = await searchParams;
  const whereMap: Record<string, Prisma.ChatMessageWhereInput> = {
    PENDING: { role: "ASSISTANT", reviewStatus: "PENDING" },
    AUTO: { role: "ASSISTANT", reviewStatus: "NONE", outcome: { in: ["ANSWERED", "CALENDAR"] } },
    DONE: { role: "ASSISTANT", reviewStatus: { in: ["APPROVED", "CORRECTED", "ANSWERED", "REJECTED"] } },
    OUT: { role: "ASSISTANT", outcome: "OUT_OF_SCOPE" },
  };
  const where = whereMap[durum] ?? whereMap.PENDING;
  const [messages, counts, poolSize] = await Promise.all([
    db.chatMessage.findMany({ where, include: { conversation: { include: { user: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    Promise.all(TABS.map((t) => db.chatMessage.count({ where: whereMap[t.key] }))),
    db.approvedAnswer.count({ where: { isActive: true } }),
  ]);

  return (
    <div>
      <PageHeader title="Chatbot soruları" description={`Doğrulanmış cevabı bulunamayan sorular buraya düşer. Yanıtladığınızda veya otomatik yanıtı doğruladığınızda öğrenci bildirim alır. Onaylı bilgi havuzunda ${poolSize} soru-cevap var.`} />
      <Tabs tabs={TABS.map((t, i) => ({ key: t.key, label: t.label, href: `/komisyon/chatbot?durum=${t.key}`, count: counts[i] }))} active={durum} />
      {messages.length === 0 ? (
        <EmptyState title="Bu listede soru yok" />
      ) : (
        <div className="space-y-3">
          {messages.map((m) => {
            const sources = parseJson<ChatSource[]>(m.sources, []);
            const rv = REVIEW_LABEL[m.reviewStatus] ?? REVIEW_LABEL.NONE;
            const auto = m.outcome === "ANSWERED" || m.outcome === "CALENDAR";
            return (
              <Card key={m.id} bodyClassName="p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs text-slate-400">
                      {m.conversation.user.firstName} {m.conversation.user.lastName} · {fmtDateTime(m.createdAt)}
                    </div>
                    <div className="mt-1 text-sm font-semibold text-slate-900">“{m.question}”</div>
                  </div>
                  <div className="flex gap-1">
                    <Badge tone={m.outcome === "NO_ANSWER" ? "amber" : m.outcome === "OUT_OF_SCOPE" ? "gray" : "blue"}>{m.outcome === "NO_ANSWER" ? "Cevap bulunamadı" : m.outcome === "OUT_OF_SCOPE" ? "Kapsam dışı" : m.outcome === "CALENDAR" ? "Takvim motoru" : "Otomatik yanıt"}</Badge>
                    <Badge tone={rv.tone}>{rv.label}</Badge>
                  </div>
                </div>
                <div className="mt-3 rounded-lg bg-slate-50 p-3 text-sm whitespace-pre-line text-slate-700">{m.content}</div>
                {sources.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-500">
                    {sources.map((s, i) => (
                      <span key={i} className="flex items-center gap-1">
                        <BookOpenCheck className="h-3 w-3" /> {s.title}
                        {s.ref ? ` · ${s.ref}` : ""}
                      </span>
                    ))}
                  </div>
                )}
                {m.staffAnswer && (
                  <div className="mt-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                    <div className="mb-1 text-[11px] font-semibold">Komisyon yanıtı</div>
                    {m.staffAnswer}
                  </div>
                )}
                {m.reviewNote && <p className="mt-2 text-xs text-slate-500">İç not: {m.reviewNote}</p>}
                {m.outcome !== "OUT_OF_SCOPE" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {m.outcome === "NO_ANSWER" && (
                      <Modal title="Soruyu yanıtla" wide trigger={<button className={btnClass("primary", "sm")}><MessageSquareReply className="h-3.5 w-3.5" /> Yanıtla</button>}>
                        <ActionForm action={reviewChatAction} className="space-y-3">
                          <input type="hidden" name="messageId" value={m.id} />
                          <input type="hidden" name="action" value="answer" />
                          <div className="rounded-lg bg-slate-50 p-3 text-sm">“{m.question}”</div>
                          <Field label="Yanıtınız" required>
                            <textarea name="answer" required rows={5} defaultValue={m.staffAnswer ?? ""} className="input" />
                          </Field>
                          <Field label="İç not (öğrenciye gösterilmez)">
                            <input name="note" className="input" />
                          </Field>
                          <PoolCheckbox />
                          <Alert tone="gray">Öğrenciye “Sorunuz cevaplanmıştır.” bildirimi gönderilir.</Alert>
                          <div className="flex justify-end">
                            <SubmitButton>Yanıtı gönder</SubmitButton>
                          </div>
                        </ActionForm>
                      </Modal>
                    )}
                    {auto && (
                      <>
                        <Modal title="Otomatik yanıtı doğrula" trigger={<button className={btnClass("success", "sm")}><CheckCircle2 className="h-3.5 w-3.5" /> Doğru – onayla</button>}>
                          <ActionForm action={reviewChatAction} className="space-y-3">
                            <input type="hidden" name="messageId" value={m.id} />
                            <input type="hidden" name="action" value="approve" />
                            <p className="text-sm text-slate-600">Öğrenciye “Size verilen yanıt doğrudur.” bildirimi gönderilir.</p>
                            <PoolCheckbox />
                            <div className="flex justify-end">
                              <SubmitButton variant="success">Onayla</SubmitButton>
                            </div>
                          </ActionForm>
                        </Modal>
                        <Modal title="Yanıtı düzelt" wide trigger={<button className={btnClass("secondary", "sm")}><PencilLine className="h-3.5 w-3.5" /> Düzelt</button>}>
                          <ActionForm action={reviewChatAction} className="space-y-3">
                            <input type="hidden" name="messageId" value={m.id} />
                            <input type="hidden" name="action" value="correct" />
                            <Field label="Doğru yanıt" required>
                              <textarea name="answer" required rows={5} defaultValue={m.staffAnswer ?? m.content} className="input" />
                            </Field>
                            <Field label="İç not">
                              <input name="note" className="input" />
                            </Field>
                            <PoolCheckbox />
                            <div className="flex justify-end">
                              <SubmitButton>Düzeltilmiş yanıtı gönder</SubmitButton>
                            </div>
                          </ActionForm>
                        </Modal>
                      </>
                    )}
                    {m.reviewStatus !== "REJECTED" && (
                      <Modal title="Yanıtı geçersiz say" trigger={<button className={btnClass("ghost", "sm")}><XCircle className="h-3.5 w-3.5" /> Reddet</button>}>
                        <ActionForm action={reviewChatAction} className="space-y-3">
                          <input type="hidden" name="messageId" value={m.id} />
                          <input type="hidden" name="action" value="reject" />
                          <Field label="Gerekçe (iç not)">
                            <input name="note" className="input" />
                          </Field>
                          <div className="flex justify-end">
                            <SubmitButton variant="danger">Geçersiz say</SubmitButton>
                          </div>
                        </ActionForm>
                      </Modal>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
