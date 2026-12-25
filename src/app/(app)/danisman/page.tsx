import { Download, GraduationCap } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META } from "@/lib/constants";
import { Alert, Card, EmptyState, PageHeader, StatCard, StatusBadge } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Danışman paneli" };

export default async function AdvisorHome() {
  const user = await requirePageUser(["ADVISOR"]);
  const students = await db.studentProfile.findMany({
    where: { advisorId: user.id },
    include: { user: true, applications: { include: { company: true, type: true, advisorItem: { include: { batch: true } } }, orderBy: { createdAt: "desc" } } },
    orderBy: { studentNo: "asc" },
  });
  const transferred = students.flatMap((s) => s.applications.filter((a) => a.status === "TRANSFERRED_TO_ADVISOR").map((a) => ({ s, a })));
  const batchIds = [...new Set(transferred.map((t) => t.a.advisorItem?.batchId).filter(Boolean))] as string[];
  const active = students.filter((s) => s.applications.some((a) => !["TRANSFERRED_TO_ADVISOR", "REJECTED", "DRAFT"].includes(a.status))).length;

  return (
    <div className="space-y-6">
      <PageHeader title="Danışmanlık yaptığım öğrenciler" description="Stajı komisyon tarafından tamamlanan öğrenciler not girişi için burada listelenir. Not girişi OBS üzerinden yapılır; bu sistem OBS'ye otomatik veri aktarmaz." />
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Öğrenci" value={students.length} icon={<GraduationCap className="h-4 w-4" />} />
        <StatCard label="Not girişi bekleyen" value={transferred.length} tone="green" />
        <StatCard label="Staj süreci devam eden" value={active} tone="blue" />
      </div>
      <Card
        title="Not girişi bekleyen öğrenciler"
        description="Staj süreciniz staj komisyonu tarafından tamamlanmıştır – danışman not girişi beklenmektedir."
        actions={batchIds.map((b, i) => (
          <a key={b} href={`/api/exports/advisor/${b}`} className="inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
            <Download className="h-3 w-3" /> Liste {batchIds.length > 1 ? i + 1 : ""} (CSV)
          </a>
        ))}
        bodyClassName="p-0"
      >
        {transferred.length === 0 ? (
          <div className="p-5">
            <EmptyState title="Not girişi bekleyen öğrenci yok" />
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Ad</th>
                <th>Soyad</th>
                <th>Öğrenci no</th>
                <th>Başlangıç</th>
                <th>Bitiş</th>
                <th>Firma</th>
                <th>Aktarım</th>
              </tr>
            </thead>
            <tbody>
              {transferred.map(({ s, a }) => (
                <tr key={a.id}>
                  <td>{s.user.firstName}</td>
                  <td>{s.user.lastName}</td>
                  <td className="font-mono text-xs">{s.studentNo}</td>
                  <td>{fmtDate(a.startDate)}</td>
                  <td>{fmtDate(a.endDate)}</td>
                  <td>{a.company?.name}</td>
                  <td className="text-xs text-slate-500">{fmtDateTime(a.advisorItem?.batch.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Tüm öğrencilerim" bodyClassName="p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Öğrenci</th>
              <th>Staj</th>
              <th>Durum</th>
            </tr>
          </thead>
          <tbody>
            {students.map((s) => {
              const a = s.applications[0];
              return (
                <tr key={s.id}>
                  <td>
                    <div className="font-medium">
                      {s.user.firstName} {s.user.lastName}
                    </div>
                    <div className="text-xs text-slate-400">{s.studentNo}</div>
                  </td>
                  <td className="text-sm">{a ? `${a.type?.name ?? ""} · ${a.company?.name ?? "—"}` : "Başvuru yok"}</td>
                  <td>{a ? <StatusBadge meta={APP_STATUS_META} value={a.status} /> : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <Alert tone="gray">Danışmanlar öğrenci belgelerine ve sicil fişlerine erişemez; yalnızca not girişi için gerekli bilgiler gösterilir.</Alert>
    </div>
  );
}
