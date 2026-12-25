import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META, CHECK_RESULT_META, type AppStatus, type CheckResult } from "@/lib/constants";
import { Badge, Card, PageHeader, StatCard } from "@/components/ui";
import { fmtDuration } from "@/lib/format";

export const metadata = { title: "Raporlar" };

function Bar({ value, max, tone = "bg-brand-500" }: { value: number; max: number; tone?: string }) {
  return (
    <div className="h-2 w-full rounded-full bg-slate-100">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${max ? (value / max) * 100 : 0}%` }} />
    </div>
  );
}

export default async function Reports() {
  await requirePageUser(["COMMISSION", "ADMIN"]);
  const [byStatus, reviews, chatByOutcome, diaryPages, companies] = await Promise.all([
    db.internshipApplication.groupBy({ by: ["status"], _count: true }),
    db.applicationReview.findMany({ select: { decision: true, durationSec: true } }),
    db.chatMessage.groupBy({ by: ["outcome"], where: { role: "ASSISTANT" }, _count: true }),
    db.diaryPage.groupBy({ by: ["status"], _count: true }),
    db.company.findMany({ include: { _count: { select: { applications: true } } }, orderBy: { applications: { _count: "desc" } }, take: 8 }),
  ]);
  const total = byStatus.reduce((a, b) => a + b._count, 0);
  const durations = reviews.map((r) => r.durationSec).filter((x): x is number => x !== null);
  const avg = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : null;
  const decisions = ["APPROVED", "REVISION_REQUESTED", "REJECTED"].map((d) => ({ d, n: reviews.filter((r) => r.decision === d).length }));
  const chatTotal = chatByOutcome.reduce((a, b) => a + b._count, 0);
  const OUT: Record<string, string> = { ANSWERED: "Kaynaktan yanıtlandı", CALENDAR: "Takvim motoru", NO_ANSWER: "Komisyona iletildi", OUT_OF_SCOPE: "Kapsam dışı" };

  return (
    <div className="space-y-6">
      <PageHeader title="Raporlar" description="Komisyon ve başvuru istatistikleri. Rakamlar veritabanından anlık hesaplanır." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Toplam başvuru" value={total} />
        <StatCard label="Ortalama inceleme süresi" value={fmtDuration(avg)} hint={`${durations.length} karar`} />
        <StatCard label="Düzeltme talepleri" value={reviews.filter(r => r.decision === "REVISION_REQUESTED").length} />
        <StatCard label="Chatbot soruları" value={chatTotal} hint={`${chatByOutcome.find((c) => c.outcome === "NO_ANSWER")?._count ?? 0} komisyona iletildi`} tone="amber" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-6">
          <Card title="Başvuru durum dağılımı">
            <ul className="space-y-2">
              {byStatus
                .sort((a, b) => b._count - a._count)
                .map((s) => (
                  <li key={s.status} className="flex items-center gap-3 text-xs">
                    <span className="w-48 shrink-0 truncate text-slate-700">{APP_STATUS_META[s.status as AppStatus]?.label ?? s.status}</span>
                    <Bar value={s._count} max={total} />
                    <span className="w-6 text-right font-semibold">{s._count}</span>
                  </li>
                ))}
            </ul>
          </Card>
        </div>
        <Card title="Komisyon kararları">
          <ul className="space-y-2 text-sm">
            {decisions.map((d) => (
              <li key={d.d} className="flex items-center gap-3">
                <span className="w-36 text-slate-700">{d.d === "APPROVED" ? "Onay" : d.d === "REJECTED" ? "Ret" : "Düzeltme talebi"}</span>
                <Bar value={d.n} max={Math.max(1, reviews.length)} tone={d.d === "APPROVED" ? "bg-emerald-500" : d.d === "REJECTED" ? "bg-red-500" : "bg-amber-500"} />
                <span className="w-6 text-right font-semibold">{d.n}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Chatbot sonuçları">
          <ul className="space-y-2 text-sm">
            {chatByOutcome.map((c) => (
              <li key={c.outcome ?? "x"} className="flex items-center gap-3">
                <span className="w-40 text-slate-700">{OUT[c.outcome ?? ""] ?? c.outcome}</span>
                <Bar value={c._count} max={Math.max(1, chatTotal)} />
                <span className="w-6 text-right font-semibold">{c._count}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Defter sayfa kararları">
          <div className="flex flex-wrap gap-2">
            {diaryPages.map((d) => (
              <Badge key={d.status} tone={d.status === "APPROVED" ? "green" : d.status === "PENDING" ? "gray" : "amber"}>
                {d.status === "APPROVED" ? "Onaylı" : d.status === "PENDING" ? "Bekliyor" : d.status === "UNREADABLE" ? "Okunamıyor" : "Düzeltme"}: {d._count}
              </Badge>
            ))}
          </div>
        </Card>
        <Card title="En çok staj yapılan firmalar">
          <ul className="space-y-1 text-sm">
            {companies.map((c) => (
              <li key={c.id} className="flex justify-between">
                <span className="truncate text-slate-700">{c.name}</span>
                <span className="font-semibold">{c._count.applications}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
