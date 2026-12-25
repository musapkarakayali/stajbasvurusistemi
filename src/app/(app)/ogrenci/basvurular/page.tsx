import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META } from "@/lib/constants";
import { EmptyState, LinkButton, PageHeader, StatusBadge } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Başvurularım" };

export default async function MyApplications() {
  const user = await requirePageUser(["STUDENT"]);
  const apps = await db.internshipApplication.findMany({ where: { studentId: user.studentProfileId! }, include: { type: true, company: true, period: true }, orderBy: { createdAt: "desc" } });
  return (
    <div>
      <PageHeader title="Başvurularım" description="Tüm staj başvurularınız ve güncel durumları." actions={<LinkButton href="/ogrenci/basvuru/yeni"><FilePlus2 className="h-4 w-4" /> Yeni başvuru</LinkButton>} />
      {apps.length === 0 ? (
        <EmptyState title="Başvuru bulunmuyor" description="İlk başvurunuzu oluşturarak başlayın." action={<LinkButton href="/ogrenci/basvuru/yeni">Başvuru oluştur</LinkButton>} />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Staj türü</th>
                <th>Firma</th>
                <th>Tarihler</th>
                <th>Tür</th>
                <th>Durum</th>
                <th>Son güncelleme</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/ogrenci/basvuru/${a.id}`} className="font-medium text-brand-700 hover:underline">
                      {a.type?.name ?? "—"}
                    </Link>
                    <div className="text-xs text-slate-400">{a.period?.name}</div>
                  </td>
                  <td>{a.company?.name ?? "—"}</td>
                  <td className="whitespace-nowrap">{a.startDate ? `${fmtDate(a.startDate)} – ${fmtDate(a.endDate)}` : "—"}</td>
                  <td>{a.isPaid ? "Ücretli" : "Ücretsiz"}</td>
                  <td>
                    <StatusBadge meta={APP_STATUS_META} value={a.status} />
                  </td>
                  <td className="whitespace-nowrap text-slate-500">{fmtDateTime(a.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
