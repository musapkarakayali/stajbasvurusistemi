import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIARY_STATUS_META } from "@/lib/constants";
import { Badge, EmptyState, PageHeader, StatusBadge, Tabs } from "@/components/ui";
import { fmtDateTime } from "@/lib/format";

export const metadata = { title: "Staj defterleri" };

const TABS = [
  { key: "IN_REVIEW", label: "İncelenecek" },
  { key: "REVISION_REQUESTED", label: "Öğrenci düzeltmesi bekleniyor" },
  { key: "APPROVED", label: "Onaylanan" },
  { key: "all", label: "Tümü" },
];

export default async function DiaryList({ searchParams }: { searchParams: Promise<{ durum?: string }> }) {
  await requirePageUser(["COMMISSION"]);
  const { durum = "IN_REVIEW" } = await searchParams;
  const where: Prisma.InternshipDiaryWhereInput = durum === "all" ? {} : durum === "IN_REVIEW" ? { status: { in: ["IN_REVIEW", "ANALYZING"] } } : { status: durum };
  const [diaries, counts] = await Promise.all([
    db.internshipDiary.findMany({
      where,
      include: { application: { include: { student: { include: { user: true } }, company: true, sicilFisi: true } }, pages: { select: { status: true } } },
      orderBy: { submittedAt: "asc" },
    }),
    db.internshipDiary.groupBy({ by: ["status"], _count: true }),
  ]);
  const count = (k: string) => (k === "all" ? counts.reduce((a, b) => a + b._count, 0) : counts.filter((c) => (k === "IN_REVIEW" ? ["IN_REVIEW", "ANALYZING"].includes(c.status) : c.status === k)).reduce((a, b) => a + b._count, 0));
  return (
    <div>
      <PageHeader title="Staj defterleri" description="Öğrencilerin yüklediği defterleri sayfa sayfa inceleyip karar verin." />
      <Tabs tabs={TABS.map((t) => ({ ...t, href: `/komisyon/defterler?durum=${t.key}`, count: count(t.key) }))} active={durum} />
      {diaries.length === 0 ? (
        <EmptyState title="Bu filtrede defter yok" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Öğrenci</th>
                <th>Firma</th>
                <th>Sayfa</th>
                <th>İlerleme</th>
                <th>Sicil fişi</th>
                <th>Durum</th>
                <th>Yükleme</th>
              </tr>
            </thead>
            <tbody>
              {diaries.map((d) => {
                const approved = d.pages.filter((p) => p.status === "APPROVED").length;
                const flagged = d.pages.filter((p) => p.status === "REVISION_REQUESTED" || p.status === "UNREADABLE").length;
                return (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/komisyon/defterler/${d.id}`} className="font-medium hover:text-brand-700">
                        {d.application.student.user.firstName} {d.application.student.user.lastName}
                      </Link>
                      <div className="text-xs text-slate-400">{d.application.student.studentNo}</div>
                    </td>
                    <td>{d.application.company?.name}</td>
                    <td>{d.pageCount}</td>
                    <td className="text-xs">
                      <span className="text-emerald-700">{approved} onay</span>
                      {flagged > 0 && <span className="text-amber-700"> · {flagged} düzeltme</span>}
                      <span className="text-slate-400"> · {d.pageCount - approved - flagged} bekliyor</span>
                    </td>
                    <td>{d.application.sicilFisi ? <Badge tone="green">Arşivde</Badge> : <Badge tone="gray">Bekleniyor</Badge>}</td>
                    <td>
                      <StatusBadge meta={DIARY_STATUS_META} value={d.status} />
                    </td>
                    <td className="text-xs whitespace-nowrap text-slate-500">{fmtDateTime(d.submittedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
