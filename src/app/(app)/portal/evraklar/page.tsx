import { Download, FileText, FileSpreadsheet, Ban } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PORTAL_CATEGORIES } from "@/lib/constants";
import { Alert, Badge, Card, PageHeader } from "@/components/ui";
import { fileUrl } from "@/components/app-parts";
import { fmtDate } from "@/lib/format";

export const metadata = { title: "Evrak merkezi" };

const AUDIENCE: Record<string, string> = { ALL: "Tüm stajlar", PAID: "Yalnızca ücretli staj", UNPAID: "Yalnızca ücretsiz staj" };

export default async function Documents() {
  await requirePageUser();
  const resources = await db.portalResource.findMany({ orderBy: [{ category: "asc" }, { createdAt: "desc" }] });
  const groups = [...new Set(resources.map((r) => r.groupKey))];
  const current = groups.map((g) => resources.find((r) => r.groupKey === g && r.isCurrent && r.isActive)).filter((r): r is NonNullable<typeof r> => !!r);
  const old = resources.filter((r) => !r.isActive || !r.isCurrent);
  const byCat = Object.keys(PORTAL_CATEGORIES).map((c) => ({ c, items: current.filter((r) => r.category === c) })).filter((x) => x.items.length);

  return (
    <div className="space-y-6">
      <PageHeader title="Evrak merkezi" description="Başvurunuzda aşağıdaki güncel form ve şablonları kullanın." />
      <Alert tone="blue">
        <strong>Ücretsiz staj:</strong> Başvuru formu + Excel bilgi formu (2 belge). <strong>Ücretli staj:</strong> Başvuru formu + Ek-2 ücret formu + Excel bilgi formu (3 belge).
      </Alert>
      {byCat.map(({ c, items }) => (
        <Card key={c} title={PORTAL_CATEGORIES[c]}>
          <div className="grid gap-3 md:grid-cols-2">
            {items.map((r) => (
              <div key={r.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-4">
                {r.fileName?.endsWith(".xlsx") ? <FileSpreadsheet className="h-8 w-8 shrink-0 text-emerald-600" /> : <FileText className="h-8 w-8 shrink-0 text-brand-600" />}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-slate-900">{r.title}</div>
                  {r.description && <p className="mt-0.5 text-xs text-slate-500">{r.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-1">
                    <Badge tone="green">Güncel: {r.versionLabel}</Badge>
                    {r.formCode && <Badge>{r.formCode}</Badge>}
                    <Badge tone={r.audience === "PAID" ? "amber" : "gray"}>{AUDIENCE[r.audience]}</Badge>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-400">Güncelleme: {fmtDate(r.createdAt)}</div>
                </div>
                {r.storageKey ? (
                  <a href={fileUrl("portal", r.id, { download: true })} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-brand-700" title="İndir">
                    <Download className="h-5 w-5" />
                  </a>
                ) : (
                  <span className="text-[11px] text-slate-400">Dosya bekleniyor</span>
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
      {old.length > 0 && (
        <Card title="Kullanımdan kaldırılmış sürümler" description="Bu sürümlerle yapılan başvurular kabul edilmez.">
          <ul className="space-y-1 text-sm">
            {old.map((r) => (
              <li key={r.id} className="flex items-center gap-2 text-slate-500">
                <Ban className="h-3.5 w-3.5 text-red-400" /> {r.title} – sürüm {r.versionLabel}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}
