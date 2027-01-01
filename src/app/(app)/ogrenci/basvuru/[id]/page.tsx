import { allowExamples } from "@/lib/fixtures/first-students";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangle, CheckCircle2, Clock, Download, FileWarning, Info, Notebook, Send, ShieldAlert, History, Paperclip } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META, DOC_STATUS_META, type AppStatus } from "@/lib/constants";
import { completionOf, currentVersion, loadApplicationFull } from "@/lib/services/applications";
import { loadCalendarContext } from "@/lib/calendar/service";
import { formatTr, toKey, validateInternshipDates } from "@/lib/calendar/engine";
import { Alert, Badge, Card, Field, KV, LinkButton, PageHeader, ProgressBar, StatusBadge, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { FileDrop } from "@/components/file-drop";
import { AutoRefresh } from "@/components/auto-refresh";
import { FileLine, Timeline } from "@/components/app-parts";
import { PaidSwitch } from "@/components/toggle-section";
import { dateInput, fmtDate, fmtDateTime } from "@/lib/format";
import { formatPhone } from "@/lib/validators";
import { exampleFilesAction, backToDraftAction, saveApplicationAction, submitApplicationAction, uploadDocumentAction, uploadExtraAction } from "../../actions";

export const metadata = { title: "Başvuru" };

export default async function ApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageUser(["STUDENT"]);
  const { id } = await params;
  const app = await loadApplicationFull(id);
  if (!app || app.studentId !== user.studentProfileId) notFound();
  const status = app.status as AppStatus;
  const completion = await completionOf(app);
  const types = await db.internshipType.findMany({ where: { isActive: true } });
  const ctx = await loadCalendarContext();
  const dates = validateInternshipDates(
    { start: app.startDate ? toKey(app.startDate) : null, end: app.endDate ? toKey(app.endDate) : null, includeSaturday: app.includeSaturday, requiredWorkDays: app.type?.requiredWorkDays },
    ctx,
  );
  const infoEditable = status === "DRAFT" || status === "NEEDS_STUDENT_ACTION";
  const docsEditable = infoEditable || status === "REVISION_REQUESTED";
  const signed = app.documents.find((d) => d.type.code === "SIGNED_ACCEPTANCE");
  const signedV = signed ? currentVersion(signed) : null;
  const extraDocs = app.documents.filter((d) => d.type.code === "EXTRA");
  const lastReview = app.reviews[0];
  const s = app.student;
  const canSubmit = docsEditable;

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={[{ label: "Başvurularım", href: "/ogrenci/basvurular" }, { label: app.type?.name ?? "Başvuru" }]}
        title={
          <span className="flex flex-wrap items-center gap-3">
            {app.type?.name ?? "Staj başvurusu"} <StatusBadge meta={APP_STATUS_META} value={status} />
          </span>
        }
        description={`${app.isPaid ? "Ücretli" : "Ücretsiz"} staj · ${app.period?.name ?? ""} · oluşturma ${fmtDate(app.createdAt)}`}
      />

      <Card>
        <Timeline status={status} />
        <Alert tone={APP_STATUS_META[status].tone} className="mt-5" icon={<Info className="h-4 w-4" />}>
          {status === "SENT_TO_BUREAU" && app.insuranceItem?.batch.status === "SIMULATED" ? "Demo aktarımı tamamlandı. Staj bürosuna gerçek e-posta gönderilmedi." : APP_STATUS_META[status].studentHint}
        </Alert>
        {status === "REJECTED" && lastReview?.comment && (
          <Alert tone="red" className="mt-3" title="Ret gerekçesi">
            {lastReview.comment}
          </Alert>
        )}
        {status === "REVISION_REQUESTED" && lastReview?.comment && (
          <Alert tone="amber" className="mt-3" title="Komisyon notu">
            {lastReview.comment}
          </Alert>
        )}
        {(status === "INTERNSHIP_ACTIVE" || status === "DIARY_REVISION" || status === "DIARY_REVIEW") && (
          <div className="mt-4 flex flex-wrap gap-2">
            <LinkButton href={`/ogrenci/defter/${app.id}`} variant={status === "DIARY_REVISION" ? "warning" : "primary"} size="sm">
              <Notebook className="h-4 w-4" /> {app.diary ? "Staj defterim" : "Staj defterini yükle"}
            </LinkButton>
          </div>
        )}
      </Card>

      {signedV && (
        <Card title="Fakülte onaylı staj kabul belgesi" description="Komisyon tarafından yüklendi. Firmanıza gösterebilirsiniz.">
          <FileLine kind="version" id={signedV.id} name={signedV.fileName} size={signedV.sizeBytes} date={signedV.createdAt} />
          <Alert tone="blue" className="mt-3" icon={<ShieldAlert className="h-4 w-4" />}>
            Staja başlamadan önce SGK işe giriş bildirgenizin yapıldığını <strong>e-Devlet</strong> üzerinden kontrol ediniz. Bu kontrol sistem tarafından yapılmaz.
          </Alert>
        </Card>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="space-y-6 xl:col-span-3">
          {status === "DRAFT" && allowExamples(user.email,user.studentNo) && completion.missingDocs.length > 0 && (
            <div className="rounded-xl border border-brand-100 bg-brand-50 p-4">
              <h2 className="text-sm font-semibold text-brand-900">Demo belgeleri</h2>
              {completion.missingInfo.length ? <a className="mt-1 block text-sm text-brand-700 underline" href="#staj-bilgileri">Önce eksik bilgileri tamamla ve kaydet →</a> :
                <ActionForm action={exampleFilesAction} className="mt-2 space-y-3">
                  <input type="hidden" name="appId" value={app.id} />
                  <p className="text-sm text-slate-700">Kaydedilen bilgilerle {app.isPaid ? "başvuru formu, Ek-2 ve Excel" : "başvuru formu ve Excel"} oluşturabilirsin. Sadece eksik belgeler eklenir. İstersen aşağıdan kendin dosya yükleyebilirsin.</p>
                  <SubmitButton variant="secondary">Örnek belgeleri ekle</SubmitButton>
                </ActionForm>}
            </div>
          )}
          {/* --- Belgeler --- */}
          <Card title="Belgeler" description={`${app.isPaid ? "Ücretli stajda 3" : "Ücretsiz stajda 2"} zorunlu belge yüklenir. Gönderdiğiniz belgeleri staj komisyonu inceleyecek.`}>
            <div className="space-y-5">
              {completion.requiredTypes.map((t) => {
                const d = app.documents.find((x) => x.typeId === t.id && !x.label);
                const v = d ? currentVersion(d) : null;
                const revision = d?.status === "REVISION_REQUESTED";
                const canUpload = infoEditable || (status === "REVISION_REQUESTED" && (revision || !d));
                const comments = d?.comments.filter((c) => !c.versionId || c.versionId === v?.id) ?? [];
                return (
                  <div key={t.id} className={`rounded-xl border p-4 ${revision ? "border-amber-300 bg-amber-50/40" : "border-slate-200"}`}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                          {v ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <FileWarning className="h-4 w-4 text-slate-400" />}
                          {t.name}
                        </div>
                        {t.description && <p className="mt-0.5 text-xs text-slate-500">{t.description}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        {d && <StatusBadge meta={DOC_STATUS_META} value={d.status} />}
                        {!v && <Badge tone="red">Yüklenmedi</Badge>}
                      </div>
                    </div>
                    {comments.length > 0 && (
                      <div className="mt-3 space-y-1">
                        {comments.map((c) => (
                          <Alert key={c.id} tone="amber" icon={<AlertTriangle className="h-4 w-4" />}>
                            <span className="font-medium">Komisyon:</span> {c.comment}
                            {c.page ? ` (sayfa ${c.page})` : ""}
                          </Alert>
                        ))}
                      </div>
                    )}
                    {v && (
                      <div className="mt-3 space-y-3">
                        <FileLine kind="version" id={v.id} name={v.fileName} size={v.sizeBytes} date={v.createdAt} extra={<Badge>v{v.versionNo}</Badge>} />
                        {d!.versions.length > 1 && (
                          <details className="text-xs text-slate-500">
                            <summary className="cursor-pointer">Önceki sürümler ({d!.versions.length - 1})</summary>
                            <ul className="mt-2 space-y-1">
                              {d!.versions
                                .filter((x) => x.id !== v.id)
                                .map((x) => (
                                  <li key={x.id}>
                                    <a href={`/api/files/version/${x.id}`} target="_blank" rel="noreferrer" className="text-brand-700 hover:underline">
                                      v{x.versionNo} – {x.fileName}
                                    </a>{" "}
                                    · {fmtDateTime(x.createdAt)}
                                  </li>
                                ))}
                            </ul>
                          </details>
                        )}
                      </div>
                    )}
                    {docsEditable && canUpload && (
                      <ActionForm action={uploadDocumentAction} className="mt-3" resetOnSuccess>
                        <input type="hidden" name="appId" value={app.id} />
                        <input type="hidden" name="typeCode" value={t.code} />
                        <FileDrop name="file" accept={t.accept} maxSizeMb={t.maxSizeMb} compact={!!v} label={v ? "Yeni sürüm yükle" : `${t.name} yükle`} hint={`${t.accept.replaceAll(",", ", ")} · en fazla ${t.maxSizeMb} MB`} required />
                        <div className="mt-2 flex justify-end">
                          <SubmitButton size="sm">{v ? "Yeni sürümü yükle" : "Yükle"}</SubmitButton>
                        </div>
                      </ActionForm>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>

          {app.extraRequests.length > 0 && (
            <Card title="İstisnai belge talepleri" description="Komisyonun gerekçe belirterek istediği ek belgeler. Rutin evrak değildir.">
              <div className="space-y-3">
                {app.extraRequests.map((r) => {
                  const doc = extraDocs.find((d) => d.id === r.documentId);
                  const v = doc ? currentVersion(doc) : null;
                  return (
                    <div key={r.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium">{r.title}</span>
                        <Badge tone={r.status === "OPEN" ? "amber" : r.status === "FULFILLED" ? "green" : "gray"}>{r.status === "OPEN" ? "Bekleniyor" : r.status === "FULFILLED" ? "Yüklendi" : "İptal"}</Badge>
                      </div>
                      <p className="mt-1 text-xs text-slate-500">Gerekçe: {r.reason}</p>
                      {v && <div className="mt-2"><FileLine kind="version" id={v.id} name={v.fileName} size={v.sizeBytes} date={v.createdAt} /></div>}
                      {r.status === "OPEN" && (
                        <ActionForm action={uploadExtraAction} className="mt-2" resetOnSuccess>
                          <input type="hidden" name="requestId" value={r.id} />
                          <FileDrop name="file" accept=".pdf,.jpg,.jpeg,.png" compact required />
                          <div className="mt-2 flex justify-end">
                            <SubmitButton size="sm">Yükle</SubmitButton>
                          </div>
                        </ActionForm>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6 xl:col-span-2">
          {/* --- Gönderim --- */}
          {["DRAFT", "NEEDS_STUDENT_ACTION", "REVISION_REQUESTED", "AUTO_CHECKING"].includes(status) && (
            <Card title="Gönderim durumu">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Tamamlanma</span>
                <span className="font-semibold tabular-nums">%{completion.percent}</span>
              </div>
              <div className="mt-2">
                <ProgressBar value={completion.percent} tone={completion.percent === 100 ? "green" : "brand"} />
              </div>
              {completion.missingDocs.length + completion.missingInfo.length > 0 ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {completion.missingDocs.map((m) => (
                    <li key={m} className="flex items-center gap-2 text-red-700">
                      <FileWarning className="h-3.5 w-3.5" /> {m} yüklenmedi
                    </li>
                  ))}
                  {completion.missingInfo.map((m) => (
                    <li key={m} className="flex items-center gap-2 text-amber-700">
                      <Clock className="h-3.5 w-3.5" /> {m} girilmedi
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> Tüm zorunlu bilgi ve belgeler tamam.
                </p>
              )}
              <div className="mt-4 flex flex-col gap-2">
                {canSubmit && (
                  <ActionForm action={submitApplicationAction}>
                    <input type="hidden" name="appId" value={app.id} />
                    <SubmitButton className="w-full" disabled={completion.percent < 100 || app.documents.some(d => d.status === "REVISION_REQUESTED")}>
                      <Send className="h-4 w-4" /> {status === "DRAFT" ? "Başvuruyu gönder" : status === "REVISION_REQUESTED" ? "Düzeltmeleri gönder" : "Tekrar kontrol et ve gönder"}
                    </SubmitButton>
                  </ActionForm>
                )}
                {status === "NEEDS_STUDENT_ACTION" && (
                  <ActionForm action={backToDraftAction}>
                    <input type="hidden" name="appId" value={app.id} />
                    <SubmitButton variant="ghost" size="sm" className="w-full">
                      Taslağa al ve düzenlemeye devam et
                    </SubmitButton>
                  </ActionForm>
                )}
              </div>
            </Card>
          )}


          {/* --- Bilgiler --- */}
          <div id="staj-bilgileri" className="scroll-mt-20" />
          <Card title="Staj bilgileri" description={infoEditable ? "Taslak olarak istediğiniz zaman kaydedebilirsiniz." : "Bu aşamada bilgiler değiştirilemez."}>
            <div className="mb-4 rounded-lg bg-slate-50 p-3">
              <KV
                items={[
                  ["Ad soyad", `${s.user.firstName} ${s.user.lastName}`],
                  ["Öğrenci no", s.studentNo],
                  ["Telefon", s.user.phone ? formatPhone(s.user.phone) : null],
                  ["E-posta", s.user.email],
                  ["T.C. kimlik no", s.tcKimlikNo ? `${s.tcKimlikNo.slice(0, 3)}•••••${s.tcKimlikNo.slice(-3)}` : null],
                  ["Sınıf", s.classYear ? `${s.classYear}. sınıf` : null],
                ]}
              />
              <Link href="/ogrenci/profil" className="mt-2 inline-block text-xs text-brand-700 hover:underline">
                Kişisel bilgileri düzenle →
              </Link>
            </div>
            {infoEditable ? (
              <ActionForm action={saveApplicationAction} className="space-y-4">
                <input type="hidden" name="appId" value={app.id} />
                <Field label="Staj türü" required>
                  <select name="typeId" defaultValue={app.typeId ?? ""} className="input">
                    {types.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Firma adı" required className="sm:col-span-2">
                    <input name="companyName" defaultValue={app.company?.name ?? ""} className="input" />
                  </Field>
                  <Field label="Firma adresi" required className="sm:col-span-2">
                    <input name="companyAddress" defaultValue={app.company?.address ?? ""} className="input" />
                  </Field>
                  <Field label="İl">
                    <input name="companyCity" defaultValue={app.company?.city ?? ""} className="input" />
                  </Field>
                  <Field label="Firma telefonu" required>
                    <input name="companyPhone" defaultValue={app.company?.phone ?? ""} className="input" placeholder="0232 000 00 00" />
                  </Field>
                  <Field label="Firma e-postası">
                    <input name="companyEmail" type="email" defaultValue={app.company?.email ?? ""} className="input" />
                  </Field>
                  <Field label="Personel sayısı">
                    <input name="employeeCount" type="number" min={1} defaultValue={app.company?.employeeCount ?? ""} className="input" />
                  </Field>
                  <Field label="İlgili kişi">
                    <input name="contactPerson" defaultValue={app.company?.contactPerson ?? ""} className="input" />
                  </Field>
                  <Field label="İlgili kişi telefonu">
                    <input name="contactPhone" defaultValue={app.company?.contactPhone ?? ""} className="input" />
                  </Field>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Başlangıç tarihi" required>
                    <input name="startDate" type="date" defaultValue={dateInput(app.startDate)} className="input" />
                  </Field>
                  <Field label="Bitiş tarihi" required>
                    <input name="endDate" type="date" defaultValue={dateInput(app.endDate)} className="input" />
                  </Field>
                  <label className="flex items-center gap-2 text-sm text-slate-700 sm:col-span-2">
                    <input type="checkbox" name="includeSaturday" value="1" defaultChecked={app.includeSaturday} /> Cumartesi günleri de çalışılacak
                  </label>
                </div>
                <PaidSwitch defaultPaid={app.isPaid}>
                  <div className="grid gap-3 rounded-lg border border-slate-200 p-3 sm:grid-cols-2">
                    <Field label="Firma vergi numarası" required>
                      <input name="taxNumber" defaultValue={app.company?.taxNumber ?? ""} className="input" />
                    </Field>
                    <Field label="Vergi dairesi">
                      <input name="taxOffice" defaultValue={app.company?.taxOffice ?? ""} className="input" />
                    </Field>
                    <Field label="Banka adı" required>
                      <input name="bankName" defaultValue={app.bankName ?? ""} className="input" />
                    </Field>
                    <Field label="IBAN" required>
                      <input name="iban" defaultValue={app.iban ?? ""} className="input font-mono" placeholder="TR.." />
                    </Field>
                  </div>
                </PaidSwitch>
                <div className="flex justify-end">
                  <SubmitButton variant="secondary">Taslağı kaydet</SubmitButton>
                </div>
              </ActionForm>
            ) : (
              <KV
                items={[
                  ["Firma", app.company?.name],
                  ["Adres", app.company?.address],
                  ["Firma telefonu", app.company?.phone ? formatPhone(app.company.phone) : null],
                  ["Tarihler", app.startDate ? `${fmtDate(app.startDate)} – ${fmtDate(app.endDate)}` : null],
                  ["İş günü", app.workDays ? `${app.workDays} gün${app.includeSaturday ? " (Cumartesi dahil)" : ""}` : null],
                  ["Ücret", app.isPaid ? `Ücretli · ${app.bankName ?? ""}` : "Ücretsiz"],
                ]}
              />
            )}
            {app.startDate && app.endDate && (
              <div className="mt-4 rounded-lg border border-slate-200 p-3">
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600">Tarih kontrolü (akademik takvime göre)</span>
                  {dates.workDays !== null && <Badge tone="blue">{dates.workDays} iş günü</Badge>}
                </div>
                <ul className="space-y-1 text-xs">
                  {dates.issues.map((i, k) => (
                    <li key={k} className={i.level === "error" ? "text-red-700" : i.level === "warning" ? "text-amber-700" : "text-slate-500"}>
                      • {i.message}
                    </li>
                  ))}
                  {dates.expectedEnd && <li className="text-slate-500">• Gerekli süre için hesaplanan bitiş: {formatTr(dates.expectedEnd)}</li>}
                </ul>
              </div>
            )}
          </Card>

          <Card title={<span className="flex items-center gap-2"><History className="h-4 w-4 text-slate-400" /> Süreç geçmişi</span>} bodyClassName="p-0">
            <ol className="divide-y divide-slate-100">
              {app.statusHistory.map((h) => (
                <li key={h.id} className="px-5 py-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <StatusBadge meta={APP_STATUS_META} value={h.toStatus} />
                    <span className="text-[11px] text-slate-400">{fmtDateTime(h.createdAt)}</span>
                  </div>
                  {h.note && <p className="mt-1 text-xs text-slate-500">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
          {extraDocs.length > 0 && app.extraRequests.length === 0 && (
            <Card title={<span className="flex items-center gap-2"><Paperclip className="h-4 w-4" /> Ek belgeler</span>}>
              {extraDocs.map((d) => {
                const v = currentVersion(d);
                return v ? <FileLine key={d.id} kind="version" id={v.id} name={v.fileName} /> : null;
              })}
            </Card>
          )}
          {signedV === null && status === "SENT_TO_BUREAU" && (
            <Alert tone="violet" icon={<Download className="h-4 w-4" />}>
              İmzalı belgeniz staj bürosundan geldiğinde komisyon tarafından buraya eklenecek ve bildirim alacaksınız.
            </Alert>
          )}
        </div>
      </div>
    </div>
  );
}
