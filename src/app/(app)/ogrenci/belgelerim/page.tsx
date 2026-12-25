import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, EmptyState, PageHeader } from "@/components/ui";
import { FileLine } from "@/components/app-parts";

export const metadata = { title: "Belgelerim" };

export default async function MyDocuments() {
  const user = await requirePageUser(["STUDENT"]);
  const apps = await db.internshipApplication.findMany({
    where: { studentId: user.studentProfileId! },
    include: { type: true, documents: { include: { type: true, versions: { orderBy: { versionNo: "desc" } } } }, diary: true },
    orderBy: { createdAt: "desc" },
  });
  return (
    <div className="space-y-6">
      <PageHeader title="Belgelerim" description="Yüklediğiniz ve komisyonun sizin için eklediği tüm belgeler. Sicil fişi gizli değerlendirme belgesi olduğundan burada gösterilmez." />
      {apps.length === 0 && <EmptyState title="Belge yok" description="Bir başvuru oluşturduğunuzda belgeleriniz burada listelenir." />}
      {apps.map((a) => (
        <Card key={a.id} title={<Link href={`/ogrenci/basvuru/${a.id}`} className="hover:text-brand-700">{a.type?.name ?? "Başvuru"}</Link>}>
          <div className="space-y-2">
            {a.documents.flatMap((d) => {
              const v = d.versions.find((x) => x.versionNo === d.currentVersionNo);
              return v
                ? [
                    <FileLine
                      key={d.id}
                      kind="version"
                      id={v.id}
                      name={`${d.type.name}${d.label ? ` – ${d.label}` : ""}`}
                      size={v.sizeBytes}
                      date={v.createdAt}
                      extra={
                        <>
                          {d.type.uploadedBy === "COMMISSION" && <Badge tone="violet">Komisyon</Badge>}
                          <Badge>v{v.versionNo}</Badge>
                        </>
                      }
                    />,
                  ]
                : [];
            })}
            {a.diary && <FileLine kind="diary" id={a.diary.id} name={`Staj defteri (orijinal yükleme, ${a.diary.pageCount} sayfa)`} date={a.diary.submittedAt} />}
            {a.documents.length === 0 && !a.diary && <p className="text-sm text-slate-400">Bu başvuruya henüz belge yüklenmedi.</p>}
          </div>
        </Card>
      ))}
    </div>
  );
}
