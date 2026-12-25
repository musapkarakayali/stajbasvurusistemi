import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Notebook } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { DIARY_PAGE_META, DIARY_STATUS_META } from "@/lib/constants";
import { Alert, Badge, Card, PageHeader, StatusBadge, cx } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { FileDrop } from "@/components/file-drop";
import { AutoRefresh } from "@/components/auto-refresh";
import { fileUrl } from "@/components/app-parts";
import { fmtDateTime } from "@/lib/format";
import { reuploadDiaryPageAction, uploadDiaryAction } from "../../actions";

export const metadata = { title: "Staj defterim" };

export default async function DiaryPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser(["STUDENT"]);
  const { id } = await params;
  const app = await db.internshipApplication.findUnique({
    where: { id },
    include: {
      type: true,
      diary: { include: { pages: { orderBy: { pageNo: "asc" }, include: { versions: { orderBy: { versionNo: "desc" } }, reviews: { orderBy: { createdAt: "desc" }, take: 1 } } } } },
    },
  });
  if (!app || app.studentId !== user.studentProfileId) notFound();
  const diary = app.diary;
  const flagged = diary?.pages.filter((p) => p.status === "REVISION_REQUESTED" || p.status === "UNREADABLE") ?? [];
  const approved = diary?.pages.filter((p) => p.status === "APPROVED").length ?? 0;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={[{ label: "Başvurularım", href: "/ogrenci/basvurular" }, { label: app.type?.name ?? "Başvuru", href: `/ogrenci/basvuru/${app.id}` }, { label: "Staj defteri" }]}
        title="Staj defterim"
        description="Defterinizi PDF olarak siz yüklersiniz. Komisyon her sayfayı ayrı değerlendirir; düzeltme istenirse yalnızca ilgili sayfaları yeniden yüklersiniz."
      />

      {!diary ? (
        app.status === "INTERNSHIP_ACTIVE" ? (
          <Card title="Defteri yükle" description="Tüm sayfaları tek bir PDF dosyası olarak yükleyiniz (en fazla 60 MB, 200 sayfa). Sistem dosyayı sayfalara ayırır.">
            <ActionForm action={uploadDiaryAction} className="space-y-3">
              <input type="hidden" name="appId" value={app.id} />
              <FileDrop name="file" accept=".pdf" maxSizeMb={60} label="Staj defteri (PDF)" hint="Taranmış veya dijital PDF" required />
              <Alert tone="gray">Sicil fişi bu ekrandan yüklenmez: firma tarafından doldurulup kapalı ve mühürlü zarf içinde staj komisyonuna elden teslim edilir.</Alert>
              <div className="flex justify-end">
                <SubmitButton>
                  <Notebook className="h-4 w-4" /> Defteri yükle
                </SubmitButton>
              </div>
            </ActionForm>
          </Card>
        ) : (
          <Alert tone="gray">Staj defteri, imzalı staj kabul belgeniz yüklendikten (staj devam ederken) sonra yüklenebilir.</Alert>
        )
      ) : (
        <>
          <Card
            title={
              <span className="flex items-center gap-2">
                {diary.fileName} <StatusBadge meta={DIARY_STATUS_META} value={diary.status} />
              </span>
            }
            description={`${diary.pageCount} sayfa · yükleme ${fmtDateTime(diary.submittedAt)} · ${approved} sayfa onaylandı`}
          >
            {diary.status === "REVISION_REQUESTED" && (
              <Alert tone="amber" icon={<AlertTriangle className="h-4 w-4" />} title={`${flagged.length} sayfada düzeltme istendi`}>
                Yalnızca aşağıda işaretli sayfaları düzeltip tek sayfalık PDF olarak yükleyiniz. Diğer sayfalarınız onaylandı ve korunuyor.
                {diary.finalNote && <div className="mt-1">Komisyon notu: {diary.finalNote}</div>}
              </Alert>
            )}
            {diary.status === "APPROVED" && (
              <Alert tone="green" icon={<CheckCircle2 className="h-4 w-4" />}>
                Defterinizin tüm sayfaları onaylandı.
              </Alert>
            )}
            {diary.status === "IN_REVIEW" && <Alert tone="blue">Defteriniz komisyon tarafından inceleniyor.</Alert>}
          </Card>

          {flagged.length > 0 && diary.status === "REVISION_REQUESTED" && (
            <div className="grid gap-4 md:grid-cols-2">
              {flagged.map((p) => {
                const v = p.versions[0];
                return (
                  <Card key={p.id} title={`Sayfa ${p.pageNo}`} actions={<StatusBadge meta={DIARY_PAGE_META} value={p.status} />}>
                    <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900">Gerekçe: {p.reviews[0]?.reason ?? "Düzeltme gerekli"}</p>
                    <a href={fileUrl("diarypage", v.id)} target="_blank" rel="noreferrer" className="text-xs text-brand-700 hover:underline">
                      Mevcut sayfayı görüntüle (v{v.versionNo})
                    </a>
                    <ActionForm action={reuploadDiaryPageAction} className="mt-3" resetOnSuccess>
                      <input type="hidden" name="pageId" value={p.id} />
                      <FileDrop name="file" accept=".pdf" maxSizeMb={15} compact label={`Sayfa ${p.pageNo} – düzeltilmiş PDF`} required />
                      <div className="mt-2 flex justify-end">
                        <SubmitButton size="sm">Sayfayı yeniden yükle</SubmitButton>
                      </div>
                    </ActionForm>
                  </Card>
                );
              })}
            </div>
          )}

          <Card title="Sayfalar">
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-10">
              {diary.pages.map((p) => (
                <a
                  key={p.id}
                  href={fileUrl("diarypage", p.versions[0].id)}
                  target="_blank"
                  rel="noreferrer"
                  className={cx(
                    "flex flex-col items-center rounded-lg border px-2 py-2 text-xs hover:shadow",
                    p.status === "APPROVED" ? "border-emerald-200 bg-emerald-50" : p.status === "PENDING" ? "border-slate-200 bg-white" : "border-amber-300 bg-amber-50",
                  )}
                >
                  <span className="text-sm font-semibold">{p.pageNo}</span>
                  <span className="text-[10px] text-slate-500">{DIARY_PAGE_META[p.status]?.label}</span>
                  {p.versions.length > 1 && <Badge className="mt-1">v{p.currentVersionNo}</Badge>}
                </a>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
