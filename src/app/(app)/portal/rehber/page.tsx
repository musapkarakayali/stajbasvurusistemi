import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Alert, Badge, PageHeader } from "@/components/ui";
import { fileUrl } from "@/components/app-parts";

export const metadata = { title: "17 adımlı rehber" };

export default async function Guide() {
  await requirePageUser();
  const steps = await db.guideStep.findMany({ where: { isActive: true }, orderBy: { stepNo: "asc" } });
  const placeholders = steps.filter((s) => s.isPlaceholder).length;
  return (
    <div className="space-y-6">
      <PageHeader title="17 adımlı staj başvuru rehberi" description="Mevcut infografik rehberin dijital karşılığı. Her adım staj komisyonu tarafından İçerik Yönetimi ekranından düzenlenir." />
      {placeholders > 0 && <Alert tone="amber">{placeholders} adımın içeriği henüz kurum tarafından girilmedi. Sistem bu adımları kendiliğinden doldurmaz.</Alert>}
      <ol className="relative space-y-4 border-l-2 border-slate-200 pl-6">
        {steps.map((s) => (
          <li key={s.id} className="relative">
            <span className="absolute top-3 -left-[35px] flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-semibold text-white ring-4 ring-slate-50">{s.stepNo}</span>
            <div className="card p-4">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-slate-900">{s.title}</h3>
                {s.isPlaceholder && <Badge tone="amber">İçerik bekleniyor</Badge>}
              </div>
              {s.description && <p className="mt-1 text-sm whitespace-pre-line text-slate-600">{s.description}</p>}
              {s.imageKey && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={fileUrl("guide", s.id)} alt={s.title} className="mt-3 max-h-96 rounded-lg border border-slate-200" />
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
