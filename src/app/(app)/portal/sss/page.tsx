import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { KNOWLEDGE_KINDS } from "@/lib/constants";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Sık sorulan sorular" };

export default async function Faq() {
  await requirePageUser();
  const [answers, docs] = await Promise.all([
    db.approvedAnswer.findMany({ where: { isActive: true }, orderBy: { updatedAt: "desc" } }),
    db.knowledgeDocument.findMany({ where: { isActive: true }, include: { chunks: true }, orderBy: { updatedAt: "desc" } }),
  ]);
  return (
    <div className="space-y-6">
      <PageHeader title="Sık sorulan sorular" description="Staj komisyonunun onayladığı yanıtlar ve chatbot'un dayandığı kaynaklar. Sorunuzu bulamazsanız sağ alttaki Staj Asistanı'na sorabilirsiniz." />
      <Card title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-emerald-600" /> Komisyonca onaylanmış yanıtlar</span>}>
        {answers.length === 0 ? (
          <p className="text-sm text-slate-400">Henüz onaylı yanıt yok.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {answers.map((a) => (
              <details key={a.id} className="group py-3">
                <summary className="cursor-pointer list-none text-sm font-medium text-slate-800 group-open:text-brand-700">{a.question}</summary>
                <p className="mt-2 text-sm whitespace-pre-line text-slate-600">{a.answer}</p>
                <p className="mt-1 text-[11px] text-slate-400">Onay: {fmtDate(a.updatedAt)}</p>
              </details>
            ))}
          </div>
        )}
      </Card>
      {docs.map((d) => (
        <Card
          key={d.id}
          title={
            <span className="flex flex-wrap items-center gap-2">
              {d.title} <Badge>{KNOWLEDGE_KINDS[d.kind] ?? d.kind}</Badge>
              {d.isPlaceholder && <Badge tone="amber">Resmî metin bekleniyor</Badge>}
            </span>
          }
          description={`${d.version ? `Sürüm ${d.version} · ` : ""}güncelleme ${fmtDate(d.updatedAt)}`}
          actions={d.sourceUrl ? <Link href={d.sourceUrl} className="text-xs text-brand-700 hover:underline" target="_blank">Kaynak</Link> : undefined}
        >
          <div className="space-y-3">
            {d.chunks.map((c) => (
              <div key={c.id} className="text-sm">
                {c.ref && <div className="text-xs font-semibold text-slate-500">{c.ref}</div>}
                <p className="whitespace-pre-line text-slate-700">{c.content}</p>
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  );
}
