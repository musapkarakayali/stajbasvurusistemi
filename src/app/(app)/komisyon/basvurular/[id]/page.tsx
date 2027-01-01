import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight, GitCompare, ShieldAlert, FilePlus2, Upload, History, CheckCircle2, AlertTriangle, XCircle, Info } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { APP_STATUS_META, CHECK_RESULT_META, DOC_STATUS_META, type AppStatus, type CheckResult } from "@/lib/constants";
import { completionOf, currentVersion, loadApplicationFull, markReviewStarted } from "@/lib/services/applications";
import { loadCalendarContext } from "@/lib/calendar/service";
import { toKey, validateInternshipDates } from "@/lib/calendar/engine";
import { Alert, Badge, Card, Field, KV, PageHeader, StatusBadge, btnClass, cx } from "@/components/ui";
import { ActionForm, Modal, SubmitButton, ActionButton } from "@/components/forms";
import { FileDrop } from "@/components/file-drop";
import { AutoRefresh } from "@/components/auto-refresh";
import { FileLine, PreviewFrame } from "@/components/app-parts";
import { fmtDate, fmtDateTime, fmtDuration } from "@/lib/format";
import { formatPhone } from "@/lib/validators";
import { cancelExtraRequestAction, decideAction, extraRequestAction, uploadSignedAction } from "../../actions";

export const metadata = { title: "Başvuru inceleme" };

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser(["COMMISSION", "ADMIN"]);
  const { id } = await params;
  const sp = await searchParams;
  const app = await loadApplicationFull(id);
  if (!app) notFound();
  const canDecide = can(user.role, "application.review");
  if (canDecide && app.status === "UNDER_REVIEW") await markReviewStarted(app.id);
  const status = app.status as AppStatus;
  const completion = await completionOf(app);
  const reviewers = await db.user.findMany({where:{id:{in:app.reviews.map(r=>r.reviewerId)}},select:{id:true,firstName:true,lastName:true}});
  const names = new Map(reviewers.map(r=>[r.id, r.firstName+" "+r.lastName]));
  const ctx = await loadCalendarContext();
  const dates = validateInternshipDates({ start: app.startDate ? toKey(app.startDate) : null, end: app.endDate ? toKey(app.endDate) : null, includeSaturday: app.includeSaturday, requiredWorkDays: app.type?.requiredWorkDays }, ctx);

  const docs = [...app.documents].sort((a, b) => a.type.sortOrder - b.type.sortOrder).filter((d) => d.currentVersionNo > 0);
  const doc = docs.find((d) => d.id === sp.belge) ?? docs[0];
  const version = doc ? (doc.versions.find((v) => v.id === sp.v) ?? currentVersion(doc)) : null;
  const prevVersion = doc && version ? doc.versions.find((v) => v.versionNo === version.versionNo - 1) : null;
  const compare = sp.karsilastir === "1" && !!prevVersion;
  const page = Math.max(1, Math.min(Number(sp.sayfa) || 1, version?.pageCount || 1));
  const link = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const merged = { belge: doc?.id, v: version?.id, sayfa: page, karsilastir: compare ? "1" : undefined, ...extra };
    for (const [k, v] of Object.entries(merged)) if (v !== undefined && v !== "") p.set(k, String(v));
    return `/komisyon/basvurular/${app.id}?${p.toString()}`;
  };
  const s = app.student;
  const reviewable = app.documents.filter((d) => d.type.uploadedBy === "STUDENT" && d.type.code !== "EXTRA" && d.currentVersionNo > 0);
  const signed = app.documents.find((d) => d.type.code === "SIGNED_ACCEPTANCE");
  const signedV = signed ? currentVersion(signed) : null;

  return (
    <div className="space-y-5">
      <PageHeader
        breadcrumb={[{ label: "Başvurular", href: "/komisyon/basvurular" }, { label: `${s.user.firstName} ${s.user.lastName}` }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {s.user.firstName} {s.user.lastName} <span className="text-base font-normal text-slate-400">{s.studentNo}</span>
            <StatusBadge meta={APP_STATUS_META} value={status} />
          </span>
        }
        description={`${app.type?.name ?? ""} · ${app.isPaid ? "Ücretli" : "Ücretsiz"} · ${app.company?.name ?? "Firma girilmedi"}${app.submittedAt ? ` · gönderim ${fmtDateTime(app.submittedAt)}` : ""}`}
      />

      <div className="grid gap-5 xl:grid-cols-12">
        {/* --- Belge görüntüleyici --- */}
        <div className="min-w-0 space-y-4 xl:col-span-7">
          <Card bodyClassName="p-0">
            <div className="flex flex-wrap gap-1 border-b border-slate-100 p-2">
              {docs.map((d) => {
                return (
                  <Link key={d.id} scroll={false} aria-current={d.id === doc?.id ? "page" : undefined} href={`/komisyon/basvurular/${app.id}?belge=${d.id}`} className={cx("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm", d.id === doc?.id ? "bg-brand-50 font-medium text-brand-700" : "text-slate-600 hover:bg-slate-50")}>
                    {d.type.name}
                    {d.label ? ` – ${d.label}` : ""}
                    {d.status === "REVISION_REQUESTED" && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />}
                  </Link>
                );
              })}
            </div>
            {!doc || !version ? (
              <p className="p-6 text-sm text-slate-400">Henüz yüklenmiş belge yok.</p>
            ) : (
              <div className="p-3">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span className="text-xs text-slate-500">Sürüm:</span>
                  {doc.versions.map((v) => (
                    <Link key={v.id} href={link({ v: v.id, sayfa: 1 })} title={fmtDateTime(v.createdAt)} className={cx("rounded px-2 py-1 text-xs", v.id === version.id ? "bg-slate-800 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200")}>
                      v{v.versionNo}
                    </Link>
                  ))}
                  {prevVersion && (
                    <Link href={link({ karsilastir: compare ? "" : "1" })} className={btnClass(compare ? "primary" : "secondary", "sm")}>
                      <GitCompare className="h-3.5 w-3.5" /> {compare ? "Karşılaştırmayı kapat" : `v${prevVersion.versionNo} ile karşılaştır`}
                    </Link>
                  )}
                  <div className="ml-auto flex items-center gap-1">
                    {version.pageCount && version.pageCount > 1 && (
                      <>
                        <Link href={link({ sayfa: Math.max(1, page - 1) })} className={btnClass("secondary", "sm")} aria-label="Önceki sayfa">
                          <ChevronLeft className="h-3.5 w-3.5" />
                        </Link>
                        <span className="px-2 text-xs text-slate-600 tabular-nums">
                          Sayfa {page} / {version.pageCount}
                        </span>
                        <Link href={link({ sayfa: Math.min(version.pageCount, page + 1) })} className={btnClass("secondary", "sm")} aria-label="Sonraki sayfa">
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </>
                    )}
                  </div>
                </div>
                {compare && prevVersion ? (
                  <div className="grid gap-2 md:grid-cols-2">
                    <div>
                      <div className="mb-1 text-xs font-medium text-slate-500">Önceki: v{prevVersion.versionNo}</div>
                      <PreviewFrame kind="version" id={prevVersion.id} mime={prevVersion.mimeType} page={page} height={620} />
                    </div>
                    <div>
                      <div className="mb-1 text-xs font-medium text-slate-500">Güncel: v{version.versionNo}</div>
                      <PreviewFrame kind="version" id={version.id} mime={version.mimeType} page={page} height={620} />
                    </div>
                  </div>
                ) : (
                  <PreviewFrame kind="version" id={version.id} mime={version.mimeType} page={page} />
                )}
                <div className="mt-2 flex items-center justify-between text-xs text-slate-400">
                  <span>
                    {version.fileName} · SHA-256 {version.sha256.slice(0, 12)}…
                  </span>
                  <a href={`/api/files/version/${version.id}?download=1`} className="text-brand-700 hover:underline">
                    İndir
                  </a>
                </div>
              </div>
            )}
          </Card>

        </div>

        {/* --- Bilgi ve karar paneli --- */}
        <div className="min-w-0 space-y-4 xl:col-span-5">
          {canDecide && status === "UNDER_REVIEW" && (
            <Card title="Komisyon kararı" description="Belgeleri inceleyip kararınızı kaydedin. Düzeltme için ilgili belgeyi seçip gerekçenizi yazın.">
              <div className="mb-4 rounded-xl bg-slate-50 p-3 text-sm">
                <p className="font-medium">Zorunlu belgeler · {completion.requiredTypes.length-completion.missingDocs.length}/{completion.requiredTypes.length} yüklendi</p>
                {completion.requiredTypes.map(t=>{
                  const item=docs.find(d=>d.typeId===t.id);
                  return item ? <Link key={t.id} href={link({belge:item.id,v:undefined,sayfa:1,karsilastir:undefined})} scroll={false}
                    className="mt-2 flex items-center justify-between gap-2 text-brand-700 hover:underline">
                    {t.name} <span className="text-xs">{doc?.id===item.id ? "Açık · " : ""}v{item.currentVersionNo}</span>
                  </Link> : <p key={t.id} className="text-red-700">{t.name} eksik</p>;
                })}
              </div>
              {completion.missingInfo.length>0 && <p className="mb-2 text-sm text-amber-800">Eksik bilgiler: {completion.missingInfo.join(", ")}</p>}
              {doc && version && doc.currentVersionNo!==version.versionNo && <p className="mb-2 text-sm text-amber-800">Eski sürüm açık. Onay için güncel sürüme dönün.</p>}
              <div className="grid gap-2 sm:grid-cols-3">
                <Modal title="Başvuruyu onayla" trigger={<button disabled={completion.percent<100 || !!(doc && version && doc.currentVersionNo!==version.versionNo)} className={`${btnClass("success")} w-full`}><CheckCircle2 className="h-4 w-4" /> Onayla</button>}>
                  <ActionForm action={decideAction} className="space-y-3">
                    <input type="hidden" name="appId" value={app.id} />
                    <input type="hidden" name="decision" value="APPROVED" />
                    <div className="rounded-lg bg-slate-50 p-3 text-sm">
                      <strong>{s.user.firstName} {s.user.lastName} · {s.studentNo}</strong>
                      <p>{app.company?.name} · {app.isPaid ? "Ücretli" : "Ücretsiz"}</p>
                      <p>{fmtDate(app.startDate)} – {fmtDate(app.endDate)} · {app.workDays} iş günü</p>
                      <ul className="mt-2 list-inside list-disc text-xs text-slate-600">
                        {reviewable.map(d=><li key={d.id}>{d.type.name} · v{d.currentVersionNo}</li>)}
                      </ul>
                    </div>
                    <Field label="Not (isteğe bağlı)">
                      <textarea name="comment" rows={2} className="input" />
                    </Field>
                    <p className="text-xs text-slate-500">Öğrenciye onay bildirimi gider. Başvuru sigorta listesine eklenir. Büroya e-posta gönderimi ayrı bir işlemdir.</p>
                    <div className="flex justify-end">
                      <SubmitButton variant="success">Başvuruyu onayla</SubmitButton>
                    </div>
                  </ActionForm>
                </Modal>
                <Modal title="Düzeltme / yeniden yükleme iste" wide trigger={<button className={`${btnClass("warning")} w-full`}><AlertTriangle className="h-4 w-4" /> Düzeltme iste</button>}>
                  <ActionForm action={decideAction} className="space-y-4">
                    <input type="hidden" name="appId" value={app.id} />
                    <input type="hidden" name="decision" value="REVISION_REQUESTED" />
                    <p className="text-sm text-slate-600">Yeniden yüklenmesi gereken belgeleri seçin. Seçilmeyen belgeler kabul edilmiş sayılır; öğrenci yalnızca seçtiklerinizi yeniden yükler.</p>
                    {reviewable.map((d) => {
                      return (
                        <div key={d.id} className="rounded-lg border border-slate-200 p-3">
                          <label className="flex items-center gap-2 text-sm font-medium">
                            <input type="checkbox" name="revisionDoc" value={d.id} /> {d.type.name}
                          </label>
                          <div className="mt-2 grid gap-2 sm:grid-cols-4">
                            <textarea name={`comment_${d.id}`} rows={2} className="input sm:col-span-3" placeholder="Öğrenciye gösterilecek açıklama" />
                            <input name={`page_${d.id}`} type="number" min={1} className="input" placeholder="Sayfa" />
                          </div>
                        </div>
                      );
                    })}
                    <Field label="Genel not (belge açıklaması yoksa zorunlu)">
                      <textarea name="comment" rows={2} className="input" />
                    </Field>
                    <div className="flex justify-end">
                      <SubmitButton variant="warning">Düzeltme talebini gönder</SubmitButton>
                    </div>
                  </ActionForm>
                </Modal>
                <Modal title="Başvuruyu reddet" trigger={<button className={`${btnClass("danger")} w-full`}><XCircle className="h-4 w-4" /> Reddet</button>}>
                  <ActionForm action={decideAction} className="space-y-3">
                    <input type="hidden" name="appId" value={app.id} />
                    <input type="hidden" name="decision" value="REJECTED" />
                    <Alert tone="red">Ret kesin bir karardır; öğrenci yeni başvuru oluşturmak zorunda kalır. Düzeltilebilir sorunlar için “Düzeltme iste” seçeneğini kullanınız.</Alert>
                    <Field label="Ret gerekçesi" required>
                      <textarea name="comment" rows={3} required className="input" />
                    </Field>
                    <div className="flex justify-end">
                      <SubmitButton variant="danger">Reddet</SubmitButton>
                    </div>
                  </ActionForm>
                </Modal>
              </div>
            </Card>
          )}
          {canDecide && status === "APPROVED" && (
            <Alert tone="teal" icon={<Info className="h-4 w-4" />}>
              Başvuru onaylandı. Sigorta aktarımı bekleniyor.{" "}
              <Link href="/komisyon/sigorta" className="font-medium underline">
                Gönderim ekranına git
              </Link>
            </Alert>
          )}
          {canDecide && (status === "SENT_TO_BUREAU" || status === "INTERNSHIP_ACTIVE") && (
            <Card title="Fakülte onaylı imzalı belge" description="Staj bürosundan dönen imzalı belgeyi yükleyin; öğrenci indirip firmasına gösterebilir.">
              {signedV && (
                <div className="mb-3">
                  <FileLine kind="version" id={signedV.id} name={signedV.fileName} size={signedV.sizeBytes} date={signedV.createdAt} />
                </div>
              )}
              <ActionForm action={uploadSignedAction} resetOnSuccess className="space-y-2">
                <input type="hidden" name="appId" value={app.id} />
                <FileDrop name="file" accept=".pdf,.jpg,.jpeg,.png" compact label={signedV ? "Yeni sürüm yükle" : "İmzalı belgeyi yükle"} required />
                <div className="flex justify-end">
                  <SubmitButton size="sm">
                    <Upload className="h-3.5 w-3.5" /> Yükle ve öğrenciyi bilgilendir
                  </SubmitButton>
                </div>
              </ActionForm>
            </Card>
          )}

          <Card title="Öğrenci ve staj bilgileri">
            <KV
              items={[
                ["Öğrenci no", s.studentNo],
                ["Sınıf", s.classYear ? `${s.classYear}. sınıf` : null],
                ["Telefon", s.user.phone ? formatPhone(s.user.phone) : null],
                ["E-posta", s.user.email],
                ["T.C. kimlik no", s.tcKimlikNo ? `${s.tcKimlikNo.slice(0, 3)}•••••${s.tcKimlikNo.slice(-3)}` : null],
                ["Danışman", s.advisor ? `${s.advisor.firstName} ${s.advisor.lastName}` : null],
                ["Firma", app.company?.name],
                ["Firma telefonu", app.company?.phone ? formatPhone(app.company.phone) : null],
                ["Adres", app.company?.address],
                ["İlgili kişi", app.company?.contactPerson],
                ["Tarihler", app.startDate ? `${fmtDate(app.startDate)} – ${fmtDate(app.endDate)}` : null],
                ["İş günü", dates.workDays !== null ? `${dates.workDays}${app.type?.requiredWorkDays ? ` / ${app.type.requiredWorkDays} gerekli` : ""}${app.includeSaturday ? " (Cmt dahil)" : ""}` : null],
                ...(app.isPaid ? ([["Vergi no", app.company?.taxNumber], ["Banka / IBAN", app.iban ? `${app.bankName ?? ""} · ${app.iban.slice(0, 6)}…${app.iban.slice(-4)}` : null]] as [string, string | null | undefined][]) : []),
              ]}
            />
            {dates.issues.filter((i) => i.level !== "info").length > 0 && (
              <ul className="mt-3 space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                {dates.issues
                  .filter((i) => i.level !== "info")
                  .map((i, k) => (
                    <li key={k}>• {i.message}</li>
                  ))}
              </ul>
            )}
          </Card>

          <Card
            title="İstisnai belge talepleri"
            description="Firma kuruluş gazetesi, imza sirküleri, eğitmen diploması, SGK hizmet dökümü gibi belgeler rutin değildir; yalnızca gerekçeli istisnai durumlarda istenir."
            actions={
              canDecide && !["REJECTED", "TRANSFERRED_TO_ADVISOR"].includes(status) ? (
                <Modal title="İstisnai belge iste" trigger={<button className={btnClass("secondary", "sm")}><FilePlus2 className="h-3.5 w-3.5" /> Talep oluştur</button>}>
                  <ActionForm action={extraRequestAction} className="space-y-3">
                    <input type="hidden" name="appId" value={app.id} />
                    <Field label="Belge adı" required>
                      <input name="title" required className="input" placeholder="örn. İmza sirküleri" />
                    </Field>
                    <Field label="Gerekçe" required hint="Öğrenciye gösterilir ve kayıt altına alınır.">
                      <textarea name="reason" required minLength={10} rows={3} className="input" />
                    </Field>
                    <div className="flex justify-end">
                      <SubmitButton>Talebi gönder</SubmitButton>
                    </div>
                  </ActionForm>
                </Modal>
              ) : undefined
            }
          >
            {app.extraRequests.length === 0 ? (
              <p className="text-sm text-slate-400">Talep yok.</p>
            ) : (
              <ul className="space-y-2">
                {app.extraRequests.map((r) => (
                  <li key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 p-2.5 text-sm">
                    <div>
                      <div className="font-medium">{r.title}</div>
                      <div className="text-xs text-slate-500">{r.reason}</div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <Badge tone={r.status === "OPEN" ? "amber" : r.status === "FULFILLED" ? "green" : "gray"}>{r.status === "OPEN" ? "Bekleniyor" : r.status === "FULFILLED" ? "Yüklendi" : "İptal"}</Badge>
                      {canDecide && r.status === "OPEN" && <ActionButton action={cancelExtraRequestAction} fields={{ requestId: r.id }} variant="ghost">İptal et</ActionButton>}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-2"><History className="h-4 w-4 text-slate-400" /> Karar geçmişi</span>} bodyClassName="p-0">
            <ol className="divide-y divide-slate-100">
              {app.reviews.map((r) => (
                <li key={r.id} className="px-5 py-2.5 text-sm">
                  <div className="flex items-center justify-between">
                    <Badge tone={r.decision === "APPROVED" ? "green" : r.decision === "REJECTED" ? "red" : "amber"}>{r.decision === "APPROVED" ? "Onay" : r.decision === "REJECTED" ? "Ret" : "Düzeltme istendi"}</Badge>
                    <span className="text-[11px] text-slate-400">
                      {names.get(r.reviewerId)} · {fmtDateTime(r.decidedAt)} · {fmtDuration(r.durationSec)}
                    </span>
                  </div>
                  {r.comment && <p className="mt-1 text-xs text-slate-600">{r.comment}</p>}
                </li>
              ))}
              {app.statusHistory.map((h) => (
                <li key={h.id} className="px-5 py-2 text-xs text-slate-500">
                  <span className="text-slate-400">{fmtDateTime(h.createdAt)}</span> · {APP_STATUS_META[h.toStatus as AppStatus]?.label}
                  {h.note ? ` – ${h.note}` : ""}
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
    </div>
  );
}
