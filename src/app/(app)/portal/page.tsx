import Link from "next/link";
import { FolderOpen, ListChecks, CalendarDays, HelpCircle, Pin, ArrowRight } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, Card, PageHeader } from "@/components/ui";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Bilgi portalı" };

const FLOW = [
  ["Başvuru", "Bilgileri gir, 2 (ücretsiz) veya 3 (ücretli) belgeyi yükle"],
  ["Komisyon", "Komisyon inceler: onay, düzeltme veya ret"],
  ["Staj bürosu", "Onaylananlar toplu Excel ile sigorta girişine gider"],
  ["Staj", "İmzalı belgeni indir, e-Devlet'ten işe girişini kontrol et"],
  ["Defter & sicil", "Defteri yükle; sicil fişi mühürlü zarfla elden teslim edilir"],
  ["Tamamlandı", "Staj onaylanır, danışmanın not girişi beklenir"],
];

export default async function PortalHome() {
  await requirePageUser();
  const announcements = await db.announcement.findMany({ where: { isActive: true }, orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }] });
  return (
    <div className="space-y-6">
      <PageHeader title="Staj bilgi portalı" description="Yönerge, formlar, şablonlar, takvim ve duyurular tek yerde. Belgelerin güncel sürümleri staj komisyonu tarafından yönetilir." />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { href: "/portal/evraklar", icon: FolderOpen, label: "Evrak merkezi", hint: "Güncel formlar ve şablonlar" },
          { href: "/portal/rehber", icon: ListChecks, label: "17 adımlı rehber", hint: "Adım adım başvuru" },
          { href: "/portal/takvim", icon: CalendarDays, label: "Takvim ve hesaplayıcı", hint: "Tatiller, iş günü hesabı" },
          { href: "/portal/sss", icon: HelpCircle, label: "Sık sorulan sorular", hint: "Onaylı yanıtlar" },
        ].map((x) => (
          <Link key={x.href} href={x.href} className="card group p-4 transition hover:border-brand-200 hover:shadow-md">
            <x.icon className="h-5 w-5 text-brand-600" />
            <div className="mt-2 text-sm font-semibold text-slate-900">{x.label}</div>
            <div className="text-xs text-slate-500">{x.hint}</div>
          </Link>
        ))}
      </div>
      <Card title="Staj süreci bir bakışta">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {FLOW.map(([t, d], i) => (
            <li key={t} className="relative rounded-lg bg-slate-50 p-3">
              <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white">{i + 1}</div>
              <div className="mt-2 text-sm font-semibold text-slate-800">{t}</div>
              <div className="mt-0.5 text-xs text-slate-500">{d}</div>
              {i < FLOW.length - 1 && <ArrowRight className="absolute top-4 -right-3 z-10 hidden h-4 w-4 text-slate-300 lg:block" />}
            </li>
          ))}
        </ol>
      </Card>
      <Card title="Duyurular" bodyClassName="p-0">
        <ul className="divide-y divide-slate-100">
          {announcements.map((a) => (
            <li key={a.id} className="px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                {a.isPinned && (
                  <Badge tone="blue">
                    <Pin className="h-3 w-3" /> Sabit
                  </Badge>
                )}
                <h3 className="text-sm font-semibold text-slate-900">{a.title}</h3>
                <span className="text-xs text-slate-400">{fmtDate(a.publishedAt)}</span>
              </div>
              <p className="mt-1 text-sm whitespace-pre-line text-slate-600">{a.body}</p>
            </li>
          ))}
          {announcements.length === 0 && <li className="p-5 text-sm text-slate-400">Yayında duyuru yok.</li>}
        </ul>
      </Card>
    </div>
  );
}
