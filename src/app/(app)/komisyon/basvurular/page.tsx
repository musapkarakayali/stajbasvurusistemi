import Link from "next/link";
import { Search, ShieldAlert } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META, type AppStatus } from "@/lib/constants";
import { Badge, EmptyState, PageHeader, StatusBadge, Tabs, btnClass } from "@/components/ui";
import { fmtDate, fmtDateTime } from "@/lib/format";

export const metadata = { title: "Başvurular" };

const FILTERS: { key: string; label: string; statuses?: AppStatus[] }[] = [
  { key: "UNDER_REVIEW", label: "İnceleme bekliyor", statuses: ["UNDER_REVIEW"] },
  { key: "REVISION_REQUESTED", label: "Düzeltme bekliyor", statuses: ["REVISION_REQUESTED", "NEEDS_STUDENT_ACTION"] },
  { key: "APPROVED", label: "Büroya gönderime hazır", statuses: ["APPROVED"] },
  { key: "ACTIVE", label: "Onaylandı / süreçte", statuses: ["SENT_TO_BUREAU", "INTERNSHIP_ACTIVE", "DIARY_REVIEW", "DIARY_REVISION", "INTERNSHIP_APPROVED", "TRANSFERRED_TO_ADVISOR"] },
  { key: "REJECTED", label: "Reddedildi", statuses: ["REJECTED"] },
  { key: "DRAFT", label: "Taslak", statuses: ["DRAFT", "AUTO_CHECKING"] },
  { key: "all", label: "Tümü" },
];

export default async function ApplicationsList({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  await requirePageUser(["COMMISSION", "ADMIN"]);
  const sp = await searchParams;
  const active = sp.durum ?? "UNDER_REVIEW";
  const q = sp.q?.trim();
  const filter = FILTERS.find((f) => f.key === active) ?? FILTERS[0];
  const where: Prisma.InternshipApplicationWhereInput = {
    ...(filter.statuses ? { status: { in: filter.statuses } } : {}),
    ...(sp.tur ? { typeId: sp.tur } : {}),
    ...(sp.ucret === "1" ? { isPaid: true } : sp.ucret === "0" ? { isPaid: false } : {}),
    ...(q
      ? {
          OR: [
            { student: { studentNo: { contains: q } } },
            { student: { user: { firstName: { contains: q } } } },
            { student: { user: { lastName: { contains: q } } } },
            { company: { name: { contains: q } } },
          ],
        }
      : {}),
  };
  const [apps, counts, types] = await Promise.all([
    db.internshipApplication.findMany({
      where,
      include: {
        student: { include: { user: true } },
        company: true,
        type: true,
        reviews: { take: 1, orderBy: { decidedAt: "desc" } },
      },
      orderBy: [{ submittedAt: "asc" }, { createdAt: "desc" }],
      take: 200,
    }),
    db.internshipApplication.groupBy({ by: ["status"], _count: true }),
    db.internshipType.findMany(),
  ]);
  const countFor = (f: (typeof FILTERS)[number]) => (f.statuses ? counts.filter((c) => f.statuses!.includes(c.status as AppStatus)).reduce((a, b) => a + b._count, 0) : counts.reduce((a, b) => a + b._count, 0));
  const qs = (extra: Record<string, string>) => {
    const p = new URLSearchParams({ ...(Object.fromEntries(Object.entries(sp).filter(([, v]) => v)) as Record<string, string>), ...extra });
    return `/komisyon/basvurular?${p.toString()}`;
  };

  return (
    <div>
      <PageHeader title="Başvurular" description="Belgeleri görüntülemek ve karar vermek için başvuruyu açın." />
      <Tabs tabs={FILTERS.map((f) => ({ key: f.key, label: f.label, href: qs({ durum: f.key }), count: countFor(f) }))} active={filter.key} />
      <form className="mb-4 flex flex-wrap items-end gap-2">
        <input type="hidden" name="durum" value={filter.key} />
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input name="q" defaultValue={q} placeholder="Öğrenci adı, numarası veya firma ara" className="input pl-9" />
        </div>
        <select name="tur" defaultValue={sp.tur ?? ""} className="input w-auto">
          <option value="">Tüm staj türleri</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select name="ucret" defaultValue={sp.ucret ?? ""} className="input w-auto">
          <option value="">Ücretli + ücretsiz</option>
          <option value="1">Ücretli</option>
          <option value="0">Ücretsiz</option>
        </select>
        <button className={btnClass("secondary")}>Filtrele</button>
      </form>
      {apps.length === 0 ? (
        <EmptyState title="Bu filtrede başvuru yok" />
      ) : (
        <div className="card overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Öğrenci</th>
                <th>Firma</th>
                <th>Staj tarihleri</th>
                <th>Tür</th>
                <th>Durum</th>
                <th>Gönderim</th>
                <th>Son karar</th><th>İşlem</th>
              </tr>
            </thead>
            <tbody>
              {apps.map((a) => {
                return (
                  <tr key={a.id} className="hover:bg-slate-50">
                    <td>
                      <Link href={`/komisyon/basvurular/${a.id}`} className="font-medium text-slate-900 hover:text-brand-700">
                        {a.student.user.firstName} {a.student.user.lastName}
                      </Link>
                      <div className="text-xs text-slate-400">{a.student.studentNo}</div>
                    </td>
                    <td className="max-w-48 truncate">{a.company?.name ?? "—"}</td>
                    <td className="whitespace-nowrap">{a.startDate ? `${fmtDate(a.startDate)} – ${fmtDate(a.endDate)}` : "—"}</td>
                    <td>
                      <div className="flex flex-col gap-0.5">
                        <span>{a.type?.code}</span>
                        <span className="text-xs text-slate-400">{a.isPaid ? "Ücretli" : "Ücretsiz"}</span>
                      </div>
                    </td>
                    <td>
                      <StatusBadge meta={APP_STATUS_META} value={a.status} />
                    </td>
                    <td className="whitespace-nowrap text-slate-500">{a.submittedAt ? fmtDateTime(a.submittedAt) : "—"}</td>
                    <td className="text-xs text-slate-500">{a.reviews[0] ? fmtDateTime(a.reviews[0].decidedAt) : "—"}</td>
                    <td><Link prefetch={false} href={`/komisyon/basvurular/${a.id}`} className={btnClass("secondary","sm")}>{a.status==="UNDER_REVIEW" ? "İncele" : "Aç"}</Link></td>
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
