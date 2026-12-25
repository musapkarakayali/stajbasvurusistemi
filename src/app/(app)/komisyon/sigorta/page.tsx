import Link from "next/link";
import { Send, FileSpreadsheet } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { eligibleForInsurance } from "@/lib/services/insurance";
import { emailMode } from "@/lib/email";
import { getSetting } from "@/lib/settings";
import { DELIVERY_STATUS_META } from "@/lib/constants";
import { Alert, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CheckAll } from "@/components/check-all";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { createInsuranceBatchAction } from "../actions";

export const metadata = { title: "Staj bürosu aktarımı" };

export default async function InsurancePage() {
  await requirePageUser(["COMMISSION"]);
  const [eligible, batches, recipient] = await Promise.all([
    eligibleForInsurance(),
    db.insuranceExportBatch.findMany({ orderBy: { createdAt: "desc" }, take: 30, include: { _count: { select: { items: true } }, exportFile: true } }),
    getSetting("bureau.email"),
  ]);
  const mode = emailMode();
  return (
    <div className="space-y-6">
      <PageHeader title="Staj bürosu aktarımı (sigorta)" description="Onaylanan başvurulardan istediğiniz sayıda öğrenciyi seçip tek Excel dosyası halinde staj bürosuna gönderin. Bu liste danışman not aktarımından ayrıdır." />
      {mode === "simulated" && (
        <Alert tone="amber" title="E-posta simülasyon modunda">
          SMTP sunucusu yapılandırılmadığı için e-postalar gerçekte gönderilmez; .eml dosyası olarak kaydedilir ve geçmişte “Simüle edildi” olarak işaretlenir. Varsayılan alıcı: {recipient}
        </Alert>
      )}
      <Card title={`Gönderime hazır başvurular (${eligible.length})`} description="Bir öğrenci yalnızca bir kez gönderilebilir; mükerrer gönderim sistem tarafından engellenir.">
        {eligible.length === 0 ? (
          <EmptyState title="Gönderime hazır başvuru yok" description="Komisyon onayı alan başvurular burada listelenir." />
        ) : (
          <ActionForm action={createInsuranceBatchAction}>
            <div className="mb-3 flex items-center justify-between">
              <CheckAll name="appId" />
              <SubmitButton>
                <FileSpreadsheet className="h-4 w-4" /> Seçilenlerle Excel oluştur ve önizle
              </SubmitButton>
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <table className="table">
                <thead>
                  <tr>
                    <th className="w-8"></th>
                    <th>Öğrenci</th>
                    <th>Firma</th>
                    <th>Tarihler</th>
                    <th>Gün</th>
                    <th>Ücret</th>
                    <th>Onay</th>
                  </tr>
                </thead>
                <tbody>
                  {eligible.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <input type="checkbox" name="appId" value={a.id} defaultChecked />
                      </td>
                      <td>
                        <Link href={`/komisyon/basvurular/${a.id}`} className="font-medium hover:text-brand-700">
                          {a.student.user.firstName} {a.student.user.lastName}
                        </Link>
                        <div className="text-xs text-slate-400">{a.student.studentNo}</div>
                      </td>
                      <td>{a.company?.name}</td>
                      <td className="whitespace-nowrap">
                        {fmtDate(a.startDate)} – {fmtDate(a.endDate)}
                      </td>
                      <td>{a.workDays ?? "—"}</td>
                      <td>{a.isPaid ? "Ücretli" : "Ücretsiz"}</td>
                      <td className="text-xs text-slate-500">{fmtDateTime(a.approvedAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </ActionForm>
        )}
      </Card>
      <Card title="Gönderim geçmişi" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Öğrenci sayısı</th>
                <th>Alıcı</th>
                <th>Durum</th>
                <th>Deneme</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {batches.map((b) => (
                <tr key={b.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(b.sentAt ?? b.createdAt)}</td>
                  <td>{b._count.items}</td>
                  <td className="text-xs">{b.recipient}</td>
                  <td>
                    <StatusBadge meta={DELIVERY_STATUS_META} value={b.status} />
                    {b.lastError && <div className="mt-0.5 max-w-56 truncate text-xs text-red-600">{b.lastError}</div>}
                  </td>
                  <td>{b.attempts}</td>
                  <td className="text-right">
                    <Link href={`/komisyon/sigorta/${b.id}`} className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
                      {b.status === "DRAFT" || b.status === "FAILED" ? (
                        <>
                          <Send className="h-3.5 w-3.5" /> Gönder
                        </>
                      ) : (
                        "Detay"
                      )}
                    </Link>
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-slate-400">
                    Henüz gönderim yok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
