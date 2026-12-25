import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { createApplicationAction } from "../../actions";

export const metadata = { title: "Yeni başvuru" };

export default async function NewApplication() {
  await requirePageUser(["STUDENT"]);
  const [types, periods, docTypes] = await Promise.all([
    db.internshipType.findMany({ where: { isActive: true }, orderBy: { code: "asc" } }),
    db.internshipPeriod.findMany({ where: { isActive: true }, orderBy: { startDate: "desc" } }),
    db.documentType.findMany({ where: { uploadedBy: "STUDENT", requiredFor: { in: ["ALL", "PAID"] } }, orderBy: { sortOrder: "asc" } }),
  ]);
  const all = docTypes.filter((d) => d.requiredFor === "ALL");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Yeni staj başvurusu" breadcrumb={[{ label: "Başvurularım", href: "/ogrenci/basvurular" }, { label: "Yeni" }]} description="Önce staj türünü ve ücret durumunu seçin. Gerekli belgeler seçiminize göre belirlenir; diğer bilgileri bir sonraki adımda taslak olarak kaydederek doldurabilirsiniz." />
      <Card>
        <ActionForm action={createApplicationAction} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Staj türü" required>
              <select name="typeId" required className="input">
                <option value="">Seçiniz</option>
                {types.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.requiredWorkDays ? ` (${t.requiredWorkDays} iş günü)` : ""}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Staj dönemi">
              <select name="periodId" className="input">
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <fieldset>
            <legend className="label">Staj ücretli mi?</legend>
            <div className="mt-1 grid gap-3 sm:grid-cols-2">
              <label className="flex cursor-pointer gap-3 rounded-xl border border-slate-200 p-4 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="isPaid" value="0" defaultChecked className="mt-1" />
                <div>
                  <div className="text-sm font-semibold">Ücretsiz staj</div>
                  <div className="mt-1 text-xs text-slate-500">{all.length} belge: {all.map((d) => d.name).join(", ")}</div>
                </div>
              </label>
              <label className="flex cursor-pointer gap-3 rounded-xl border border-slate-200 p-4 has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50">
                <input type="radio" name="isPaid" value="1" className="mt-1" />
                <div>
                  <div className="text-sm font-semibold">Ücretli staj</div>
                  <div className="mt-1 text-xs text-slate-500">{docTypes.length} belge: {docTypes.map((d) => d.name).join(", ")}</div>
                </div>
              </label>
            </div>
            <p className="mt-2 text-xs text-slate-400">Ücret durumunu taslak aşamasında değiştirebilirsiniz.</p>
          </fieldset>
          <div className="flex justify-end">
            <SubmitButton>Taslağı oluştur ve devam et</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
