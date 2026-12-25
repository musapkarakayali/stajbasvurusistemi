import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, Sparkles, CheckCircle2, AlertTriangle, EyeOff, CheckCheck, Archive } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db, parseJson } from "@/lib/db";
import { DIARY_PAGE_META, DIARY_STATUS_META } from "@/lib/constants";
import { Alert, Badge, Card, Field, PageHeader, StatusBadge, btnClass, cx } from "@/components/ui";
import { ActionForm, ActionButton, SubmitButton } from "@/components/forms";
import { AutoRefresh } from "@/components/auto-refresh";
import { PreviewFrame, fileUrl } from "@/components/app-parts";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { approveAllPagesAction, approveInternshipAction, finishDiaryAction, reviewDiaryPageAction } from "../../actions";

export const metadata = { title: "Defter inceleme" };

export default async function DiaryReview({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ sayfa?: string }> }) {
  const user = await requirePageUser(["COMMISSION"]);
  const { id } = await params;
  const sp = await searchParams;
  const diary = await db.internshipDiary.findUnique({
    where: { id },
    include: {
      application: { include: { student: { include: { user: true } }, company: true, sicilFisi: true } },
      pages: { orderBy: { pageNo: "asc" }, include: { versions: { orderBy: { versionNo: "desc" } }, reviews: { orderBy: { createdAt: "desc" } } } },
    },
  });
  if (!diary) notFound();
  const criteria = await db.diaryCriterion.findMany({ where: { isActive: true }, orderBy: { sortOrder: "asc" } });
  const saved = parseJson<Record<string, string>>(diary.criteria, {});
  const pageNo = Math.max(1, Math.min(Number(sp.sayfa) || diary.pages.find((p) => p.status === "PENDING")?.pageNo || 1, diary.pageCount));
  const page = diary.pages.find((p) => p.pageNo === pageNo)!;
  const v = page.versions[0];
  const pending = diary.pages.filter((p) => p.status === "PENDING").length;
  const flagged = diary.pages.filter((p) => p.status === "REVISION_REQUESTED" || p.status === "UNREADABLE");
  const reviewOpen = diary.status === "IN_REVIEW" || diary.status === "ANALYZING";
  const s = diary.application.student;
  const nav = (n: number) => `/komisyon/defterler/${diary.id}?sayfa=${n}`;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={[{ label: "Staj defterleri", href: "/komisyon/defterler" }, { label: `${s.user.firstName} ${s.user.lastName}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {s.user.firstName} {s.user.lastName} <span className="text-base font-normal text-slate-400">{s.studentNo}</span>
            <StatusBadge meta={DIARY_STATUS_META} value={diary.status} />
          </span>
        }
        description={`${diary.application.company?.name ?? ""} · ${fmtDate(diary.application.startDate)} – ${fmtDate(diary.application.endDate)} · ${diary.pageCount} sayfa · yükleme ${fmtDateTime(diary.submittedAt)}`}
        actions={
          <Link href={`/komisyon/basvurular/${diary.applicationId}`} className={btnClass("secondary", "sm")}>
            Başvuruyu aç
          </Link>
        }
      />

      <Card bodyClassName="p-3">
        <div className="flex flex-wrap gap-1.5">
          {diary.pages.map((p) => {
            return (
              <Link
                key={p.id}
                href={nav(p.pageNo)}
                title={DIARY_PAGE_META[p.status]?.label}
                className={cx(
                  "relative flex h-9 w-9 items-center justify-center rounded-md border text-xs font-semibold",
                  p.pageNo === pageNo && "ring-2 ring-brand-500 ring-offset-1",
                  p.status === "APPROVED" ? "border-emerald-200 bg-emerald-50 text-emerald-700" : p.status === "PENDING" ? "border-slate-200 bg-white text-slate-600" : "border-amber-300 bg-amber-50 text-amber-800",
                )}
              >
                {p.pageNo}
                {p.currentVersionNo > 1 && <span className="absolute -bottom-1 -right-1 rounded bg-slate-700 px-0.5 text-[8px] text-white">v{p.currentVersionNo}</span>}
              </Link>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-slate-500">
          <span>{pending} sayfa karar bekliyor</span>
          <span>{flagged.length} sayfa düzeltme</span>
        </div>
      </Card>

      <div className="grid gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <Card bodyClassName="p-3">
            <div className="mb-2 flex items-center justify-between">
              <Link href={nav(Math.max(1, pageNo - 1))} className={btnClass("secondary", "sm")}>
                <ChevronLeft className="h-3.5 w-3.5" /> Önceki
              </Link>
              <span className="text-sm font-medium">
                Sayfa {pageNo} / {diary.pageCount} <StatusBadge meta={DIARY_PAGE_META} value={page.status} />
              </span>
              <Link href={nav(Math.min(diary.pageCount, pageNo + 1))} className={btnClass("secondary", "sm")}>
                Sonraki <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
            <PreviewFrame kind="diarypage" id={v.id} mime="application/pdf" height={760} />
          </Card>
        </div>
        <div className="space-y-4 xl:col-span-5">

          {reviewOpen ? (
            <Card title="Sayfa kararı">
              <ActionForm action={reviewDiaryPageAction} className="space-y-3" key={page.id + page.status}>
                <input type="hidden" name="pageId" value={page.id} />
                <Field label="Gerekçe" hint="Düzeltme veya okunamıyor kararında zorunludur; öğrenciye aynen iletilir.">
                  <textarea name="reason" rows={2} className="input" defaultValue={page.status !== "APPROVED" && page.status !== "PENDING" ? page.reviews[0]?.reason ?? "" : ""} />
                </Field>
                <div className="grid grid-cols-3 gap-2">
                  <SubmitButton name="decision" value="APPROVED" variant="success" size="sm">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Onayla
                  </SubmitButton>
                  <SubmitButton name="decision" value="REVISION_REQUESTED" variant="warning" size="sm">
                    <AlertTriangle className="h-3.5 w-3.5" /> Düzeltme
                  </SubmitButton>
                  <SubmitButton name="decision" value="UNREADABLE" variant="danger" size="sm">
                    <EyeOff className="h-3.5 w-3.5" /> Okunamıyor
                  </SubmitButton>
                </div>
              </ActionForm>
              {pending > 0 && (
                <div className="mt-3 border-t border-slate-100 pt-3">
                  <ActionButton action={approveAllPagesAction} fields={{ diaryId: diary.id }} confirm={`Karar verilmemiş ${pending} sayfanın tamamı onaylansın mı?`}>
                    <CheckCheck className="h-3.5 w-3.5" /> Bekleyen {pending} sayfayı onayla
                  </ActionButton>
                </div>
              )}
            </Card>
          ) : (
            <Alert tone="gray">Defter şu anda incelemeye açık değil ({DIARY_STATUS_META[diary.status]?.label}).</Alert>
          )}

          {page.reviews.length > 0 && (
            <Card title="Sayfa geçmişi" bodyClassName="p-0">
              <ul className="divide-y divide-slate-100">
                {page.reviews.map((r) => (
                  <li key={r.id} className="px-5 py-2 text-xs">
                    <StatusBadge meta={DIARY_PAGE_META} value={r.decision} /> <span className="text-slate-400">v{r.versionNo} · {fmtDateTime(r.createdAt)}</span>
                    {r.reason && <div className="mt-0.5 text-slate-600">{r.reason}</div>}
                  </li>
                ))}
                {page.versions.length > 1 &&
                  page.versions.slice(1).map((pv) => (
                    <li key={pv.id} className="px-5 py-2 text-xs">
                      <a href={fileUrl("diarypage", pv.id)} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                        Önceki sürüm v{pv.versionNo}
                      </a>{" "}
                      <span className="text-slate-400">{fmtDateTime(pv.createdAt)}</span>
                    </li>
                  ))}
              </ul>
            </Card>
          )}

          {diary.status === "IN_REVIEW" && (
            <Card title="İncelemeyi tamamla" description="Kriterler komisyonca belirlenir ve yönetimden düzenlenebilir; buradaki liste örnektir ve kesinleşmemiştir.">
              <ActionForm action={finishDiaryAction} className="space-y-3">
                <input type="hidden" name="diaryId" value={diary.id} />
                {criteria.map((c) => (
                  <div key={c.id} className="flex items-center justify-between gap-3">
                    <div className="text-sm">
                      {c.name}
                      {c.description && <div className="text-xs text-slate-400">{c.description}</div>}
                    </div>
                    <select name={`criterion_${c.id}`} defaultValue={saved[c.id] ?? ""} className="input w-36">
                      <option value="">Değerlendirilmedi</option>
                      <option value="UYGUN">Uygun</option>
                      <option value="UYGUN_DEGIL">Uygun değil</option>
                    </select>
                  </div>
                ))}
                <Field label="Genel not (öğrenciye iletilir)">
                  <textarea name="note" rows={2} className="input" defaultValue={diary.finalNote ?? ""} />
                </Field>
                {pending > 0 && <Alert tone="amber">Tamamlamadan önce {pending} sayfa için karar vermelisiniz.</Alert>}
                <div className="flex justify-end">
                  <SubmitButton disabled={pending > 0}>{flagged.length ? `Düzeltme talebini gönder (${flagged.length} sayfa)` : "Defteri onayla"}</SubmitButton>
                </div>
              </ActionForm>
            </Card>
          )}

          {diary.status === "APPROVED" && (
            <Card title="Staj onayı">
              {diary.application.sicilFisi ? (
                diary.application.status === "DIARY_REVIEW" ? (
                  <ActionButton action={approveInternshipAction} fields={{ appId: diary.applicationId }} variant="success" size="md" confirm="Stajı onaylanmıştır olarak işaretlensin mi?">
                    <CheckCircle2 className="h-4 w-4" /> Stajı onayla
                  </ActionButton>
                ) : (
                  <p className="text-sm text-emerald-700">Staj onaylandı.</p>
                )
              ) : (
                <Alert tone="amber" icon={<Archive className="h-4 w-4" />}>
                  Staj onayı için elden teslim edilen sicil fişinin taranıp arşive eklenmesi gerekir.{" "}
                  <Link href={`/komisyon/sicil?ogrenci=${s.studentNo}`} className="font-medium underline">
                    Sicil arşivine git
                  </Link>
                </Alert>
              )}
            </Card>
          )}
          <p className="text-[11px] text-slate-400">İnceleyen: {user.firstName} {user.lastName}</p>
          {diary.application.sicilFisi && <Badge tone="green">Sicil fişi arşivde</Badge>}
        </div>
      </div>
    </div>
  );
}
