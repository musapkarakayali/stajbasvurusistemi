import { Pencil, Plus } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Alert, Badge, Card, Field, PageHeader, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { saveDiaryCriterionAction } from "../icerik/actions";

export const metadata = { title: "Defter kriterleri" };
export default async function RulesPage() {
  await requirePageUser(["COMMISSION", "ADMIN"]);
  const criteria = await db.diaryCriterion.findMany({ orderBy: { sortOrder: "asc" } });
  return (
    <div className="space-y-6">
      <Card
        title="Staj defteri değerlendirme kriterleri"
        description="Defter ret kriterleri henüz kesinleşmedi. Aşağıdakiler örnek kriterlerdir; komisyon kendi kriterlerini tanımlamalıdır."
        actions={
          <Modal title="Yeni kriter" trigger={<button className={btnClass("secondary", "sm")}><Plus className="h-3.5 w-3.5" /> Kriter ekle</button>}>
            <ActionForm action={saveDiaryCriterionAction} className="space-y-3">
              <Field label="Kriter" required>
                <input name="name" required className="input" />
              </Field>
              <Field label="Açıklama">
                <input name="description" className="input" />
              </Field>
              <div className="flex justify-end">
                <SubmitButton>Ekle</SubmitButton>
              </div>
            </ActionForm>
          </Modal>
        }
        bodyClassName="p-0"
      >
        <ul className="divide-y divide-slate-100">
          {criteria.map((c) => (
            <li key={c.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
              <div className={!c.isActive ? "opacity-50" : ""}>
                <div className="text-sm">{c.name}</div>
                {c.description && <div className="text-xs text-slate-400">{c.description}</div>}
              </div>
              <Modal title="Kriteri düzenle" trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                <ActionForm action={saveDiaryCriterionAction} className="space-y-3">
                  <input type="hidden" name="id" value={c.id} />
                  <Field label="Kriter" required>
                    <input name="name" defaultValue={c.name} required className="input" />
                  </Field>
                  <Field label="Açıklama">
                    <input name="description" defaultValue={c.description ?? ""} className="input" />
                  </Field>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" name="isActive" value="1" defaultChecked={c.isActive} /> Etkin
                  </label>
                  <div className="flex justify-end">
                    <SubmitButton>Kaydet</SubmitButton>
                  </div>
                </ActionForm>
              </Modal>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
