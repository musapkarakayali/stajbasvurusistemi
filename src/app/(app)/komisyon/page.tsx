import Link from "next/link";
import { FileText, Clock, CheckCircle2, XCircle, Send, Notebook, MessagesSquare, AlertTriangle, Timer, Hourglass, ArrowRightLeft, ShieldQuestion } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META } from "@/lib/constants";
import { Card, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { fmtDuration, fmtRelative } from "@/lib/format";

export const metadata = { title: "Komisyon – Genel bakış" };

export default async function CommissionHome() {
  const user = await requirePageUser(["COMMISSION"]);
  const byStatus = await db.internshipApplication.groupBy({ by: ["status"], _count: true });
  const c = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const total = byStatus.reduce((a, b) => a + b._count, 0);
  const [chatPending, diaryPending, reviews, recent, myReviews, readyBureau] = await Promise.all([
    db.chatMessage.count({ where: { reviewStatus: "PENDING" } }),
    db.internshipDiary.count({ where: { status: "IN_REVIEW" } }),
    db.applicationReview.findMany({ where: { durationSec: { not: null } }, select: { durationSec: true, reviewerId: true } }),
    db.applicationStatusHistory.findMany({ orderBy: { createdAt: "desc" }, take: 8, include: { application: { include: { student: { include: { user: true } } } } } }),
    db.applicationReview.count({ where: { reviewerId: user.id } }),
    db.internshipApplication.count({ where: { status: "APPROVED", insuranceItem: null } }),
  ]);
  const avg = reviews.length ? Math.round(reviews.reduce((a, r) => a + (r.durationSec ?? 0), 0) / reviews.length) : null;
  const reviewers = await db.user.findMany({ where: { role: "COMMISSION" }, select: { id: true, firstName: true, lastName: true } });
  const load = reviewers.map((r) => ({ name: `${r.firstName} ${r.lastName}`, n: reviews.filter((x) => x.reviewerId === r.id).length }));
  const maxLoad = Math.max(1, ...load.map((l) => l.n));

  return (
    <div className="space-y-6">
      <PageHeader title="Genel bakış" description={`Hoş geldiniz, ${user.firstName}. Bugün incelemeniz gereken işler ve süreç istatistikleri.`} />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatCard label="Toplam başvuru" value={total} icon={<FileText className="h-4 w-4" />} href="/komisyon/basvurular?durum=all" />
        <StatCard label="İnceleme bekleyen" value={c("UNDER_REVIEW")} tone="indigo" icon={<Clock className="h-4 w-4" />} href="/komisyon/basvurular?durum=UNDER_REVIEW" />
        <StatCard label="Öğrenci düzeltmesi bekleyen" value={c("REVISION_REQUESTED")} tone="amber" icon={<AlertTriangle className="h-4 w-4" />} href="/komisyon/basvurular?durum=REVISION_REQUESTED" />
        <StatCard label="Büroya gönderime hazır" value={readyBureau} tone="teal" icon={<Send className="h-4 w-4" />} href="/komisyon/sigorta" />
        <StatCard label="Onaylanan" value={c("APPROVED") + c("SENT_TO_BUREAU") + c("INTERNSHIP_ACTIVE") + c("DIARY_REVIEW") + c("DIARY_REVISION") + c("INTERNSHIP_APPROVED") + c("TRANSFERRED_TO_ADVISOR")} tone="green" icon={<CheckCircle2 className="h-4 w-4" />} />
        <StatCard label="Reddedilen" value={c("REJECTED")} tone="red" icon={<XCircle className="h-4 w-4" />} href="/komisyon/basvurular?durum=REJECTED" />
        <StatCard label="İncelenecek defter" value={diaryPending} tone="violet" icon={<Notebook className="h-4 w-4" />} href="/komisyon/defterler" />
        <StatCard label="Danışmana aktarılacak" value={c("INTERNSHIP_APPROVED")} tone="green" icon={<ArrowRightLeft className="h-4 w-4" />} href="/komisyon/danisman-aktarim" />
        <StatCard label="Cevap bekleyen soru" value={chatPending} tone="amber" icon={<MessagesSquare className="h-4 w-4" />} href="/komisyon/chatbot" />
        <StatCard label="Ortalama inceleme süresi" value={fmtDuration(avg)} icon={<Timer className="h-4 w-4" />} hint={`${reviews.length} karar üzerinden`} />
        <StatCard label="Verdiğim karar" value={myReviews} icon={<Hourglass className="h-4 w-4" />} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Komisyon iş yükü" description="Üye başına verilen başvuru kararı">
          <ul className="space-y-3">
            {load.map((l) => (
              <li key={l.name}>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-700">{l.name}</span>
                  <span className="font-semibold tabular-nums">{l.n}</span>
                </div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-brand-500" style={{ width: `${(l.n / maxLoad) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        </Card>
        <Card title="Son hareketler" bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {recent.map((h) => (
              <li key={h.id} className="px-5 py-2.5">
                <Link href={`/komisyon/basvurular/${h.applicationId}`} className="block hover:bg-slate-50">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-sm text-slate-800">
                      {h.application.student.user.firstName} {h.application.student.user.lastName}
                    </span>
                    <span className="text-[11px] whitespace-nowrap text-slate-400">{fmtRelative(h.createdAt)}</span>
                  </div>
                  <StatusBadge meta={APP_STATUS_META} value={h.toStatus} />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
