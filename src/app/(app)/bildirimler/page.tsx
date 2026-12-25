import Link from "next/link";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CHANNEL_LABELS, DELIVERY_STATUS_META, NOTIFICATION_EVENTS, type Channel } from "@/lib/constants";
import { Badge, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { fmtDateTime } from "@/lib/format";
import { markAllReadAction } from "../ayarlar/actions";

export const metadata = { title: "Bildirimler" };

export default async function NotificationsPage() {
  const user = await requirePageUser();
  const items = await db.notification.findMany({ where: { userId: user.id }, include: { deliveries: true }, orderBy: { createdAt: "desc" }, take: 100 });
  const unread = items.filter((n) => !n.readAt).length;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Bildirimler"
        description={`${unread} okunmamış bildirim`}
        actions={
          unread > 0 && (
            <ActionForm action={markAllReadAction}>
              <SubmitButton variant="secondary" size="sm">
                Tümünü okundu say
              </SubmitButton>
            </ActionForm>
          )
        }
      />
      {items.length === 0 ? (
        <EmptyState title="Bildirim yok" />
      ) : (
        <Card bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {items.map((n) => (
              <li key={n.id} className={n.readAt ? "" : "bg-brand-50/40"}>
                <Link href={n.link ?? "#"} className="block px-5 py-3 hover:bg-slate-50">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.readAt && <span className="h-2 w-2 rounded-full bg-brand-600" />}
                    <span className="text-sm font-medium text-slate-900">{n.title}</span>
                    <Badge>{NOTIFICATION_EVENTS[n.event] ?? n.event}</Badge>
                    <span className="ml-auto text-xs text-slate-400">{fmtDateTime(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-sm whitespace-pre-line text-slate-600">{n.body}</p>
                  {n.deliveries.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {n.deliveries.map((d) => (
                        <span key={d.id} className="flex items-center gap-1 text-[11px] text-slate-500">
                          {CHANNEL_LABELS[d.channel as Channel] ?? d.channel}: <StatusBadge meta={DELIVERY_STATUS_META} value={d.status} />
                        </span>
                      ))}
                    </div>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
