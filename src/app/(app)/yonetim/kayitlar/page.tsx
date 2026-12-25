import type { Prisma } from "@prisma/client";
import { RotateCcw } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CHANNEL_LABELS, DELIVERY_STATUS_META, type Channel } from "@/lib/constants";
import { Badge, Card, PageHeader, StatusBadge, Tabs, btnClass } from "@/components/ui";
import { ActionButton } from "@/components/forms";
import { fmtDateTime } from "@/lib/format";
import { retryDeliveryAction, retryJobAction } from "../actions";

export const metadata = { title: "Kayıtlar" };

const TABS = [
  { key: "islem", label: "İşlem kayıtları (audit)" },
  { key: "eposta", label: "E-posta kayıtları" },
  { key: "bildirim", label: "Bildirim gönderimleri" },
  { key: "is", label: "Arka plan işleri" },
];

export default async function LogsPage({ searchParams }: { searchParams: Promise<{ sekme?: string; q?: string }> }) {
  await requirePageUser(["ADMIN"]);
  const { sekme = "islem", q } = await searchParams;
  return (
    <div>
      <PageHeader title="Kayıtlar ve işlem geçmişi" description="Kim, ne zaman, hangi işlemi yaptı. Kayıtlar değiştirilemez; yalnızca görüntülenir." />
      <Tabs tabs={TABS.map((t) => ({ ...t, href: `/yonetim/kayitlar?sekme=${t.key}` }))} active={sekme} />
      {sekme === "islem" && <AuditTab q={q} />}
      {sekme === "eposta" && <EmailTab />}
      {sekme === "bildirim" && <DeliveryTab />}
      {sekme === "is" && <JobTab />}
    </div>
  );
}

async function AuditTab({ q }: { q?: string }) {
  const where: Prisma.AuditLogWhereInput = q ? { OR: [{ action: { contains: q } }, { entityId: { contains: q } }, { actor: { email: { contains: q } } }] } : {};
  const logs = await db.auditLog.findMany({ where, include: { actor: true }, orderBy: { createdAt: "desc" }, take: 300 });
  return (
    <>
      <form className="mb-3 flex gap-2">
        <input type="hidden" name="sekme" value="islem" />
        <input name="q" defaultValue={q} placeholder="İşlem, kayıt kimliği veya kullanıcı e-postası" className="input max-w-md" />
        <button className={btnClass("secondary")}>Filtrele</button>
      </form>
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="table text-xs">
            <thead>
              <tr>
                <th>Zaman</th>
                <th>Kullanıcı</th>
                <th>İşlem</th>
                <th>Kayıt</th>
                <th>Ayrıntı</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
                  <td>{l.actor ? l.actor.email : <span className="text-slate-400">sistem</span>}</td>
                  <td className="font-mono">{l.action}</td>
                  <td className="font-mono text-slate-500">
                    {l.entityType} {l.entityId?.slice(-8)}
                  </td>
                  <td className="max-w-md truncate text-slate-500" title={l.details ?? ""}>
                    {l.details}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

async function EmailTab() {
  const logs = await db.emailLog.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <Card bodyClassName="p-0">
      <table className="table text-xs">
        <thead>
          <tr>
            <th>Zaman</th>
            <th>Alıcı</th>
            <th>Konu</th>
            <th>Durum</th>
            <th>Sağlayıcı</th>
            <th>Deneme</th>
          </tr>
        </thead>
        <tbody>
          {logs.map((l) => (
            <tr key={l.id}>
              <td className="whitespace-nowrap">{fmtDateTime(l.createdAt)}</td>
              <td>{l.to}</td>
              <td className="max-w-xs truncate">{l.subject}</td>
              <td>
                <StatusBadge meta={DELIVERY_STATUS_META} value={l.status} />
                {l.error && <div className="text-red-600">{l.error}</div>}
              </td>
              <td>{l.provider}</td>
              <td>{l.attempts}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

async function DeliveryTab() {
  const list = await db.notificationDelivery.findMany({ include: { notification: { include: { user: true } } }, orderBy: [{ status: "asc" }, { createdAt: "desc" }], take: 200 });
  return (
    <Card bodyClassName="p-0">
      <table className="table text-xs">
        <thead>
          <tr>
            <th>Zaman</th>
            <th>Kullanıcı</th>
            <th>Bildirim</th>
            <th>Kanal</th>
            <th>Durum</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {list.map((d) => (
            <tr key={d.id}>
              <td className="whitespace-nowrap">{fmtDateTime(d.createdAt)}</td>
              <td>{d.notification.user.email}</td>
              <td className="max-w-xs truncate">{d.notification.title}</td>
              <td>{CHANNEL_LABELS[d.channel as Channel] ?? d.channel}</td>
              <td>
                <StatusBadge meta={DELIVERY_STATUS_META} value={d.status} />
                {d.error && <div className="text-red-600">{d.error}</div>}
                {d.attempts > 1 && <span className="text-slate-400"> · {d.attempts} deneme</span>}
              </td>
              <td className="text-right">
                {d.status === "FAILED" && (
                  <ActionButton action={retryDeliveryAction} fields={{ id: d.id }}>
                    <RotateCcw className="h-3 w-3" /> Yeniden dene
                  </ActionButton>
                )}
              </td>
            </tr>
          ))}
          {list.length === 0 && (
            <tr>
              <td colSpan={6} className="text-center text-slate-400">
                Harici kanal gönderimi yok (kullanıcılar yalnızca uygulama içi bildirim almayı seçmiş).
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </Card>
  );
}

async function JobTab() {
  const jobs = await db.job.findMany({ orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <Card bodyClassName="p-0">
      <table className="table text-xs">
        <thead>
          <tr>
            <th>Oluşturma</th>
            <th>Tür</th>
            <th>Durum</th>
            <th>Deneme</th>
            <th>Hata</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.id}>
              <td className="whitespace-nowrap">{fmtDateTime(j.createdAt)}</td>
              <td className="font-mono">{j.type}</td>
              <td>
                <Badge tone={j.status === "DONE" ? "green" : j.status === "FAILED" ? "red" : "blue"}>{j.status}</Badge>
              </td>
              <td>
                {j.attempts}/{j.maxAttempts}
              </td>
              <td className="max-w-sm truncate text-red-600" title={j.lastError ?? ""}>
                {j.lastError}
              </td>
              <td className="text-right">
                {j.status === "FAILED" && (
                  <ActionButton action={retryJobAction} fields={{ id: j.id }}>
                    <RotateCcw className="h-3 w-3" /> Yeniden dene
                  </ActionButton>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
