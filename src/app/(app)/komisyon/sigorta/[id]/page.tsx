import { notFound } from "next/navigation";
import { Download, Send, RotateCcw, X } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { batchRows } from "@/lib/services/insurance";
import { emailMode } from "@/lib/email";
import { getSetting } from "@/lib/settings";
import { DELIVERY_STATUS_META } from "@/lib/constants";
import { Alert, Card, Field, PageHeader, StatusBadge, btnClass } from "@/components/ui";
import { ActionForm, SubmitButton, ActionButton } from "@/components/forms";
import { fmtDateTime } from "@/lib/format";
import { cancelInsuranceBatchAction, sendInsuranceBatchAction } from "../../actions";

export const metadata = { title: "Gönderim partisi" };

export default async function BatchPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePageUser(["COMMISSION"]);
  const { id } = await params;
  const batch = await db.insuranceExportBatch.findUnique({ where: { id }, include: { items: true, exportFile: true } });
  if (!batch) notFound();
  const [columns, logs] = await Promise.all([getSetting("insurance.columns"), db.emailLog.findMany({ where: { relatedType: "InsuranceExportBatch", relatedId: id }, orderBy: { createdAt: "desc" } })]);
  const rows = batchRows(batch.items);
  const editable = batch.status === "DRAFT" || batch.status === "FAILED";
  const mode = emailMode();

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={[{ label: "Staj bürosu aktarımı", href: "/komisyon/sigorta" }, { label: "Gönderim partisi" }]}
        title={
          <span className="flex items-center gap-3">
            {rows.length} öğrencilik gönderim <StatusBadge meta={DELIVERY_STATUS_META} value={batch.status} />
          </span>
        }
        description={`Oluşturma ${fmtDateTime(batch.createdAt)}${batch.sentAt ? ` · gönderim ${fmtDateTime(batch.sentAt)}` : ""} · ${batch.attempts} deneme`}
        actions={
          batch.exportFile && (
            <a href={`/api/files/export/${batch.exportFile.id}?download=1`} className={btnClass("secondary")}>
              <Download className="h-4 w-4" /> Excel dosyasını indir
            </a>
          )
        }
      />
      {batch.status === "FAILED" && <Alert tone="red" title="Son gönderim başarısız oldu">{batch.lastError} — Bilgileri kontrol edip yeniden deneyebilirsiniz.</Alert>}
      {batch.status === "SIMULATED" && <Alert tone="amber" title="Simülasyon">Bu parti SMTP yapılandırılmadığı için gerçekte e-postayla gönderilmedi. Excel dosyasını indirip staj bürosuna manuel iletebilirsiniz.</Alert>}

      <Card title="Excel önizleme" description={`Staj bürosunun mevcut şablonundaki ${columns.length} sütun (sütun ayarları: Yönetim › Ayarlar)`} bodyClassName="p-0">
        <div className="max-h-[420px] overflow-auto">
          <table className="table text-xs">
            <thead className="sticky top-0">
              <tr>
                {columns.map((c) => (
                  <th key={c.key} className="whitespace-nowrap">
                    {c.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {columns.map((c) => {
                    let v = r[c.key];
                    if (c.key === "tcKimlikNo" && typeof v === "string") v = `${v.slice(0, 3)}•••••${v.slice(-3)}`;
                    if (c.key === "iban" && typeof v === "string" && v) v = `${v.slice(0, 6)}…${v.slice(-4)}`;
                    return (
                      <td key={c.key} className="whitespace-nowrap">
                        {v === null || v === undefined || v === "" ? <span className="text-slate-300">—</span> : String(v)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="border-t border-slate-100 px-4 py-2 text-[11px] text-slate-400">Önizlemede T.C. kimlik no ve IBAN maskelenmiştir; Excel dosyasında tam değerler yer alır.</p>
      </Card>

      <Card title="E-posta" description={editable ? "Alıcı, konu ve metni göndermeden önce düzenleyebilirsiniz. Excel dosyası otomatik eklenir." : "Gönderilen e-posta"}>
        {editable ? (
          <ActionForm action={sendInsuranceBatchAction} className="space-y-3">
            <input type="hidden" name="batchId" value={batch.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Alıcı" required>
                <input name="recipient" type="email" defaultValue={batch.recipient} required className="input" />
              </Field>
              <Field label="Konu" required>
                <input name="subject" defaultValue={batch.subject} required className="input" />
              </Field>
            </div>
            <Field label="Metin">
              <textarea name="body" defaultValue={batch.body} rows={7} className="input font-mono text-xs" />
            </Field>
            <div className="text-xs text-slate-500">Ek: {batch.exportFile?.fileName}</div>
            {mode === "simulated" && <Alert tone="amber">SMTP yapılandırılmadı: gönderim simüle edilecek ve açıkça “simülasyon” olarak kaydedilecek.</Alert>}
            <div className="flex flex-wrap justify-end gap-2">
              <SubmitButton confirm={`${rows.length} öğrencinin bilgileri ${mode === "simulated" ? "(simülasyon) " : ""}staj bürosuna gönderilsin mi?`}>
                {batch.status === "FAILED" ? <RotateCcw className="h-4 w-4" /> : <Send className="h-4 w-4" />}
                {batch.status === "FAILED" ? "Yeniden dene" : "Staj bürosuna gönder"}
              </SubmitButton>
            </div>
          </ActionForm>
        ) : null}
        {editable && (
          <div className="mt-3 border-t border-slate-100 pt-3">
            <ActionButton action={cancelInsuranceBatchAction} fields={{ batchId: batch.id }} variant="ghost" confirm="Parti iptal edilsin mi? Öğrenciler yeniden seçilebilir hale gelir.">
              <X className="h-3.5 w-3.5" /> Partiyi iptal et
            </ActionButton>
          </div>
        )}
        {!editable && (
          <div className="space-y-2 text-sm">
            <div>
              <span className="text-slate-500">Alıcı:</span> {batch.recipient}
            </div>
            <div>
              <span className="text-slate-500">Konu:</span> {batch.subject}
            </div>
            <pre className="rounded-lg bg-slate-50 p-3 text-xs whitespace-pre-wrap text-slate-700">{batch.body}</pre>
          </div>
        )}
      </Card>

      <Card title="Gönderim kayıtları" bodyClassName="p-0">
        <table className="table">
          <thead>
            <tr>
              <th>Zaman</th>
              <th>Alıcı</th>
              <th>Durum</th>
              <th>Sağlayıcı</th>
              <th>Hata</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id}>
                <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                <td className="text-xs">{l.to}</td>
                <td>
                  <StatusBadge meta={DELIVERY_STATUS_META} value={l.status} />
                </td>
                <td className="text-xs">{l.provider}</td>
                <td className="text-xs text-red-600">{l.error}</td>
              </tr>
            ))}
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center text-slate-400">
                  Henüz gönderim denemesi yok.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
