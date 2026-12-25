import Link from "next/link";
import { ArrowRightLeft, CheckCircle2, Download, RotateCcw } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { advisorProviders } from "@/lib/services/advisor";
import { getSetting } from "@/lib/settings";
import { DELIVERY_STATUS_META, DIARY_STATUS_META } from "@/lib/constants";
import { Alert, Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionButton, ActionForm, SubmitButton } from "@/components/forms";
import { CheckAll } from "@/components/check-all";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { approveInternshipAction, retryAdvisorBatchAction, transferAction } from "../actions";

export const metadata = { title: "Onay ve danışman aktarımı" };

export default async function AdvisorTransfer() {
  await requirePageUser(["COMMISSION"]);
  const [toApprove, approved, batches, providerId, columns] = await Promise.all([
    db.internshipApplication.findMany({ where: { status: "DIARY_REVIEW" }, include: { student: { include: { user: true } }, company: true, diary: true, sicilFisi: true }, orderBy: { endDate: "asc" } }),
    db.internshipApplication.findMany({ where: { status: "INTERNSHIP_APPROVED", advisorItem: null }, include: { student: { include: { user: true, advisor: true } }, company: true }, orderBy: { updatedAt: "asc" } }),
    db.advisorTransferBatch.findMany({ orderBy: { createdAt: "desc" }, take: 20, include: { items: { include: { application: { include: { student: { include: { user: true } } } } } }, exportFile: true } }),
    getSetting("advisor.provider"),
    getSetting("advisor.columns"),
  ]);
  const provider = advisorProviders.find((p) => p.id === providerId) ?? advisorProviders[0];

  return (
    <div className="space-y-6">
      <PageHeader title="Staj onayı ve danışman aktarımı" description="Defteri ve sicil fişi tamamlanan stajı onaylayın, ardından öğrenciyi danışmanın not gireceği listeye aktarın. Bu liste sigorta Excel'inden tamamen ayrıdır; OBS'ye otomatik not girişi yapılmaz." />
      <Alert tone="blue" title={`Aktarım hedefi: ${provider.label}`}>
        Online Excel platformu (Google Sheets / OneDrive / SharePoint) henüz belirlenmediği için aktarım değiştirilebilir bir bağlayıcı üzerinden yapılır. Şu an üretilen XLSX/CSV dosyası danışmanlarla paylaşılır. Sütunlar: {columns.map((c) => c.header).join(", ")}.
      </Alert>

      <Card title={`Onay bekleyen stajlar (${toApprove.length})`} description="Defter tüm sayfalarıyla onaylanmış ve sicil fişi arşivlenmiş olmalıdır.">
        {toApprove.length === 0 ? (
          <p className="text-sm text-slate-400">Defter incelemesindeki staj yok.</p>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Öğrenci</th>
                <th>Firma</th>
                <th>Defter</th>
                <th>Sicil fişi</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {toApprove.map((a) => {
                const ready = a.diary?.status === "APPROVED" && !!a.sicilFisi;
                return (
                  <tr key={a.id}>
                    <td>
                      <Link href={`/komisyon/basvurular/${a.id}`} className="font-medium hover:text-brand-700">
                        {a.student.user.firstName} {a.student.user.lastName}
                      </Link>
                      <div className="text-xs text-slate-400">{a.student.studentNo}</div>
                    </td>
                    <td>{a.company?.name}</td>
                    <td>
                      {a.diary ? (
                        <Link href={`/komisyon/defterler/${a.diary.id}`}>
                          <StatusBadge meta={DIARY_STATUS_META} value={a.diary.status} />
                        </Link>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{a.sicilFisi ? <Badge tone="green">Arşivde</Badge> : <Link href={`/komisyon/sicil?ogrenci=${a.student.studentNo}`}><Badge tone="amber">Bekleniyor</Badge></Link>}</td>
                    <td className="text-right">
                      {ready ? (
                        <ActionButton action={approveInternshipAction} fields={{ appId: a.id }} variant="success" confirm="Stajı onaylanmıştır olarak işaretlensin mi?">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Stajı onayla
                        </ActionButton>
                      ) : (
                        <span className="text-xs text-slate-400">Ön koşullar eksik</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </Card>

      <Card title={`Stajı onaylanmıştır – aktarım bekleyenler (${approved.length})`}>
        {approved.length === 0 ? (
          <EmptyState title="Aktarılacak öğrenci yok" />
        ) : (
          <ActionForm action={transferAction}>
            <div className="mb-3 flex items-center justify-between">
              <CheckAll name="appId" />
              <SubmitButton confirm="Seçilen öğrenciler danışman listesine aktarılsın mı? Aynı öğrenci ikinci kez aktarılamaz.">
                <ArrowRightLeft className="h-4 w-4" /> AKTAR
              </SubmitButton>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-8"></th>
                    <th>Ad</th>
                    <th>Soyad</th>
                    <th>Öğrenci no</th>
                    <th>Başlangıç</th>
                    <th>Bitiş</th>
                    <th>Firma</th>
                    <th>Danışman</th>
                  </tr>
                </thead>
                <tbody>
                  {approved.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <input type="checkbox" name="appId" value={a.id} defaultChecked />
                      </td>
                      <td>{a.student.user.firstName}</td>
                      <td>{a.student.user.lastName}</td>
                      <td className="font-mono text-xs">{a.student.studentNo}</td>
                      <td>{fmtDate(a.startDate)}</td>
                      <td>{fmtDate(a.endDate)}</td>
                      <td>{a.company?.name}</td>
                      <td className="text-xs">{a.student.advisor ? `${a.student.advisor.firstName} ${a.student.advisor.lastName}` : <span className="text-amber-700">Atanmamış</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ActionForm>
        )}
      </Card>

      <Card title="Aktarım geçmişi" bodyClassName="p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Tarih</th>
              <th>Öğrenciler</th>
              <th>Hedef</th>
              <th>Durum</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {batches.map((b) => (
              <tr key={b.id}>
                <td className="whitespace-nowrap">{fmtDateTime(b.createdAt)}</td>
                <td className="text-xs">{b.items.map((i) => `${i.application.student.user.firstName} ${i.application.student.user.lastName}`).join(", ")}</td>
                <td className="text-xs">{advisorProviders.find((p) => p.id === b.provider)?.label ?? b.provider}</td>
                <td>
                  <StatusBadge meta={DELIVERY_STATUS_META} value={b.status} />
                  {b.lastError && <div className="text-xs text-red-600">{b.lastError}</div>}
                </td>
                <td className="text-right whitespace-nowrap">
                  {b.exportFile && (
                    <a href={`/api/files/export/${b.exportFile.id}?download=1`} className="mr-2 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                      <Download className="h-3 w-3" /> XLSX
                    </a>
                  )}
                  <a href={`/api/exports/advisor/${b.id}`} className="mr-2 inline-flex items-center gap-1 text-xs text-brand-700 hover:underline">
                    <Download className="h-3 w-3" /> CSV
                  </a>
                  {b.status === "FAILED" && (
                    <ActionButton action={retryAdvisorBatchAction} fields={{ batchId: b.id }}>
                      <RotateCcw className="h-3 w-3" /> Yeniden dene
                    </ActionButton>
                  )}
                </td>
              </tr>
            ))}
            {batches.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-slate-400">
                  Henüz aktarım yapılmadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
