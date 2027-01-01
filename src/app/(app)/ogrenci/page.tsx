import Link from "next/link";
import { ArrowRight, Bell, CalendarDays, FilePlus2, Megaphone, Notebook, Download, AlertTriangle } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { APP_STATUS_META, CALENDAR_EVENT_TYPES, type AppStatus } from "@/lib/constants";
import { completionOf, loadApplicationFull } from "@/lib/services/applications";
import { upcomingEvents } from "@/lib/calendar/service";
import { Alert, Badge, Card, EmptyState, LinkButton, PageHeader, ProgressBar, StatusBadge } from "@/components/ui";
import { Timeline } from "@/components/app-parts";
import { fmtDate, fmtRelative } from "@/lib/format";

export const metadata = { title: "Panelim" };

export default async function StudentHome() {
  const user = await requirePageUser(["STUDENT"]);
  const apps = await db.internshipApplication.findMany({ where: { studentId: user.studentProfileId! }, orderBy: { createdAt: "desc" }, select: { id: true, status: true } });
  const active = apps.find((a) => !["REJECTED", "TRANSFERRED_TO_ADVISOR"].includes(a.status)) ?? apps[0];
  const full = active ? await loadApplicationFull(active.id) : null;
  const completion = full ? await completionOf(full) : null;
  const [notifications, events, announcements, profile] = await Promise.all([
    db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 5 }),
    upcomingEvents(5),
    db.announcement.findMany({ where: { isActive: true }, orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }], take: 3 }),
    db.studentProfile.findUnique({ where: { id: user.studentProfileId! }, include: { user: true, advisor: true } }),
  ]);
  const profileMissing = !profile?.user.phone || !profile?.tcKimlikNo || !profile?.birthDate || !profile?.classYear;
  const signed = full?.documents.find((d) => d.type.code === "SIGNED_ACCEPTANCE");
  const signedV = signed?.versions.find((v) => v.versionNo === signed.currentVersionNo);
  const status = full?.status as AppStatus | undefined;

  return (
    <div className="space-y-6">
      <PageHeader title={`Merhaba, ${user.firstName}`} description={`Öğrenci no: ${user.studentNo}${profile?.advisor ? ` · Danışman: ${profile.advisor.title ?? ""} ${profile.advisor.firstName} ${profile.advisor.lastName}` : ""}`} />

      {profileMissing && (
        <Alert tone="amber" title="Profil bilgileriniz eksik" icon={<AlertTriangle className="h-4 w-4" />}>
          Başvurunun gönderilebilmesi için telefon, T.C. kimlik no, doğum tarihi ve sınıf bilgileriniz gereklidir.{" "}
          <Link href="/ogrenci/profil" className="font-medium underline">
            Profili tamamla
          </Link>
        </Alert>
      )}

      {!full ? (
        <section className="rounded-2xl border border-brand-100 bg-white p-5 shadow-sm sm:p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">Başvurularım · 0 kayıt</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">İlk staj başvurunu oluştur</h2>
              <p className="mt-1 text-sm text-slate-600">Henüz başvurun yok. Taslağı kaydedip daha sonra devam edebilirsin.</p>
            </div>
            <LinkButton href="/ogrenci/basvuru/yeni"><FilePlus2 className="h-4 w-4" /> Yeni başvuru oluştur</LinkButton>
          </div>
          <ol className="my-5 grid gap-3 sm:grid-cols-3">
            {[
              ["Stajını seç", "Staj türünü, dönemi ve ücret durumunu belirle."],
              ["Bilgileri kaydet", "Firma bilgilerini ve başlangıç ile bitiş tarihlerini gir."],
              ["Belgeleri yükle", "Başvuru formu ve Excel dosyasını ekle. Ücretli staj için Ek-2 de gerekli."],
            ].map(([title,body],i) => <li className="rounded-xl bg-slate-50 p-4" key={title}>
              <div className="flex items-center gap-2 text-sm font-semibold"><span className="grid h-6 w-6 place-items-center rounded-full bg-brand-100 text-xs text-brand-800">{i+1}</span>{title}</div>
              <p className="mt-2 text-sm text-slate-600">{body}</p>
            </li>)}
          </ol>
          <div className="flex flex-wrap gap-5 text-sm font-medium text-brand-700">
            <Link href="/portal/evraklar">Güncel formları indir →</Link>
            <Link href="/portal/takvim">Staj günlerini hesapla →</Link>
          </div>
        </section>
      ) : (
        <Card
          title={
            <span className="flex items-center gap-2">
              {full.type?.name ?? "Staj başvurusu"} <StatusBadge meta={APP_STATUS_META} value={full.status} />
            </span>
          }
          description={`${full.company?.name ?? "Firma bilgisi girilmedi"} · ${full.isPaid ? "Ücretli" : "Ücretsiz"} staj${full.startDate ? ` · ${fmtDate(full.startDate)} – ${fmtDate(full.endDate)}` : ""}`}
          actions={
            <LinkButton href={`/ogrenci/basvuru/${full.id}`} size="sm">
              Başvuruya git <ArrowRight className="h-3.5 w-3.5" />
            </LinkButton>
          }
        >
          <Timeline status={status!} />
          <div className="mt-6 grid gap-4 lg:grid-cols-3">
            <div className="rounded-lg bg-slate-50 p-4 lg:col-span-2">
              <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">Şimdi ne yapmalıyım?</div>
              <p className="mt-1 text-sm text-slate-700">{APP_STATUS_META[status!].studentHint}</p>
              {status === "INTERNSHIP_ACTIVE" && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {signedV && (
                    <a href={`/api/files/version/${signedV.id}?download=1`} className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-medium text-slate-700 ring-1 ring-slate-300">
                      <Download className="h-3.5 w-3.5" /> İmzalı belgeyi indir
                    </a>
                  )}
                  <LinkButton href={`/ogrenci/defter/${full.id}`} size="sm" variant="secondary">
                    <Notebook className="h-3.5 w-3.5" /> Staj defterini yükle
                  </LinkButton>
                </div>
              )}
              {status === "DIARY_REVISION" && (
                <div className="mt-3">
                  <LinkButton href={`/ogrenci/defter/${full.id}`} size="sm" variant="warning">
                    Düzeltilecek sayfaları gör
                  </LinkButton>
                </div>
              )}
            </div>
            {completion && ["DRAFT", "NEEDS_STUDENT_ACTION", "REVISION_REQUESTED"].includes(full.status) && (
              <div className="rounded-lg border border-slate-200 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-slate-700">Başvuru tamamlanma</span>
                  <span className="font-semibold tabular-nums">%{completion.percent}</span>
                </div>
                <div className="mt-2">
                  <ProgressBar value={completion.percent} tone={completion.percent === 100 ? "green" : "brand"} />
                </div>
                {(completion.missingDocs.length > 0 || completion.missingInfo.length > 0) && (
                  <ul className="mt-3 space-y-0.5 text-xs text-slate-500">
                    {completion.missingDocs.map((d) => (
                      <li key={d}>• {d} yüklenmedi</li>
                    ))}
                    {completion.missingInfo.slice(0, 4).map((d) => (
                      <li key={d}>• {d} eksik</li>
                    ))}
                    {completion.missingInfo.length > 4 && <li>• +{completion.missingInfo.length - 4} bilgi daha</li>}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title={<span className="flex items-center gap-2"><Bell className="h-4 w-4 text-slate-400" /> Son bildirimler</span>} actions={<Link href="/bildirimler" className="text-xs text-brand-700 hover:underline">Tümü</Link>} bodyClassName="p-0">
          {notifications.length === 0 ? (
            <p className="p-5 text-sm text-slate-400">Bildirim yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {notifications.map((n) => (
                <li key={n.id} className="px-5 py-3">
                  <Link href={n.link ?? "/bildirimler"} className="block">
                    <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                      {!n.readAt && <span className="h-1.5 w-1.5 rounded-full bg-brand-600" />}
                      {n.title}
                    </div>
                    <div className="line-clamp-2 text-xs text-slate-500">{n.body}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400">{fmtRelative(n.createdAt)}</div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={<span className="flex items-center gap-2"><CalendarDays className="h-4 w-4 text-slate-400" /> Yaklaşan tarihler</span>} actions={<Link href="/portal/takvim" className="text-xs text-brand-700 hover:underline">Takvim</Link>} bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {events.map((e) => (
              <li key={e.id} className="flex items-start gap-3 px-5 py-3">
                <div className="w-14 shrink-0 text-center">
                  <div className="text-lg leading-none font-semibold text-slate-800">{e.startDate.getUTCDate()}</div>
                  <div className="text-[11px] text-slate-500 uppercase">{e.startDate.toLocaleDateString("tr-TR", { month: "short", timeZone: "UTC" })}</div>
                </div>
                <div className="min-w-0">
                  <div className="text-sm text-slate-800">{e.title}</div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    <Badge tone={CALENDAR_EVENT_TYPES[e.type]?.tone}>{CALENDAR_EVENT_TYPES[e.type]?.label ?? e.type}</Badge>
                    {!e.isVerified && <Badge tone="amber">Doğrulanmadı</Badge>}
                  </div>
                </div>
              </li>
            ))}
            {events.length === 0 && <li className="p-5 text-sm text-slate-400">Kayıtlı yaklaşan tarih yok.</li>}
          </ul>
        </Card>
        <Card title={<span className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-slate-400" /> Duyurular</span>} actions={<Link href="/portal" className="text-xs text-brand-700 hover:underline">Portal</Link>} bodyClassName="p-0">
          <ul className="divide-y divide-slate-100">
            {announcements.map((a) => (
              <li key={a.id} className="px-5 py-3">
                <div className="flex items-center gap-2 text-sm font-medium text-slate-800">
                  {a.isPinned && <Badge tone="blue">Sabit</Badge>}
                  {a.title}
                </div>
                <div className="line-clamp-2 text-xs text-slate-500">{a.body}</div>
              </li>
            ))}
            {announcements.length === 0 && <li className="p-5 text-sm text-slate-400">Duyuru yok.</li>}
          </ul>
        </Card>
      </div>
    </div>
  );
}
