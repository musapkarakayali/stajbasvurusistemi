import { Pencil, Plus } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Alert, Badge, Card, Field, PageHeader, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { dateInput, fmtDate } from "@/lib/format";
import { saveDepartmentAction, savePeriodAction, saveTypeAction } from "../actions";

export const metadata = { title: "Birimler, dönemler, staj türleri" };

export default async function UnitsPage() {
  await requirePageUser(["ADMIN"]);
  const [faculty, departments, periods, types] = await Promise.all([
    db.faculty.findFirst(),
    db.department.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } }),
    db.internshipPeriod.findMany({ include: { _count: { select: { applications: true } } }, orderBy: { startDate: "desc" } }),
    db.internshipType.findMany({ include: { _count: { select: { applications: true } } }, orderBy: { code: "asc" } }),
  ]);
  type T = (typeof types)[number];
  type P = (typeof periods)[number];
  const TypeForm = ({ t }: { t?: T }) => (
    <ActionForm action={saveTypeAction} className="space-y-3">
      {t && <input type="hidden" name="id" value={t.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        {!t && (
          <Field label="Kod" required>
            <input name="code" required className="input font-mono" />
          </Field>
        )}
        <Field label="Ad" required>
          <input name="name" defaultValue={t?.name} required className="input" />
        </Field>
        <Field label="Gerekli iş günü" hint="Boş bırakılırsa süre kontrolü yapılmaz.">
          <input name="requiredWorkDays" type="number" min={1} max={200} defaultValue={t?.requiredWorkDays ?? ""} className="input" />
        </Field>
        <Field label="Kuralın dayanağı" hint="örn. Yönerge md. 7 – doğrulanmadıysa VARSAYIM yazın">
          <input name="ruleSource" defaultValue={t?.ruleSource ?? ""} className="input" />
        </Field>
      </div>
      <Field label="Açıklama">
        <input name="description" defaultValue={t?.description ?? ""} className="input" />
      </Field>
      {t && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" value="1" defaultChecked={t.isActive} /> Başvuruya açık
        </label>
      )}
      <div className="flex justify-end">
        <SubmitButton>Kaydet</SubmitButton>
      </div>
    </ActionForm>
  );
  const PeriodForm = ({ p }: { p?: P }) => (
    <ActionForm action={savePeriodAction} className="space-y-3">
      {p && <input type="hidden" name="id" value={p.id} />}
      <Field label="Dönem adı" required>
        <input name="name" defaultValue={p?.name} required className="input" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Başlangıç" required>
          <input name="startDate" type="date" defaultValue={dateInput(p?.startDate ?? null)} required className="input" />
        </Field>
        <Field label="Bitiş" required>
          <input name="endDate" type="date" defaultValue={dateInput(p?.endDate ?? null)} required className="input" />
        </Field>
      </div>
      {p && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" value="1" defaultChecked={p.isActive} /> Etkin
        </label>
      )}
      <div className="flex justify-end">
        <SubmitButton>Kaydet</SubmitButton>
      </div>
    </ActionForm>
  );

  return (
    <div className="space-y-6">
      <PageHeader title="Birimler, dönemler ve staj türleri" description={faculty?.name} />
      <Card
        title="Staj türleri"
        description="Gerekli iş günü sayısı tarih kontrollerinde ve hesaplayıcıda kullanılır."
        actions={
          <Modal title="Yeni staj türü" wide trigger={<button className={btnClass("secondary", "sm")}><Plus className="h-3.5 w-3.5" /> Ekle</button>}>
            <TypeForm />
          </Modal>
        }
        bodyClassName="p-0"
      >
        <table className="table">
          <thead>
            <tr>
              <th>Kod</th>
              <th>Ad</th>
              <th>Gerekli iş günü</th>
              <th>Dayanak</th>
              <th>Başvuru</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {types.map((t) => (
              <tr key={t.id}>
                <td className="font-mono text-xs">{t.code}</td>
                <td>
                  {t.name} {!t.isActive && <Badge>Pasif</Badge>}
                </td>
                <td>{t.requiredWorkDays ?? <span className="text-slate-400">tanımsız</span>}</td>
                <td className="text-xs">{t.ruleSource?.includes("VARSAYIM") ? <Badge tone="amber">{t.ruleSource}</Badge> : t.ruleSource}</td>
                <td>{t._count.applications}</td>
                <td className="text-right">
                  <Modal title={t.name} wide trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                    <TypeForm t={t} />
                  </Modal>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {types.some((t) => t.ruleSource?.includes("VARSAYIM")) && <Alert tone="amber">“VARSAYIM” işaretli süreler prototip için girilmiştir; yönergeye göre doğrulanıp düzeltilmelidir.</Alert>}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card
          title="Staj dönemleri"
          actions={
            <Modal title="Yeni dönem" trigger={<button className={btnClass("secondary", "sm")}><Plus className="h-3.5 w-3.5" /> Ekle</button>}>
              <PeriodForm />
            </Modal>
          }
          bodyClassName="p-0"
        >
          <table className="table">
            <tbody>
              {periods.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.name} {!p.isActive && <Badge>Pasif</Badge>}
                    <div className="text-xs text-slate-400">
                      {fmtDate(p.startDate)} – {fmtDate(p.endDate)} · {p._count.applications} başvuru
                    </div>
                  </td>
                  <td className="text-right">
                    <Modal title={p.name} trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                      <PeriodForm p={p} />
                    </Modal>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card
          title="Bölümler"
          actions={
            <Modal title="Yeni bölüm" trigger={<button className={btnClass("secondary", "sm")}><Plus className="h-3.5 w-3.5" /> Ekle</button>}>
              <ActionForm action={saveDepartmentAction} className="space-y-3">
                <Field label="Ad" required>
                  <input name="name" required className="input" />
                </Field>
                <Field label="Kod" required>
                  <input name="code" required className="input font-mono" />
                </Field>
                <div className="flex justify-end">
                  <SubmitButton>Kaydet</SubmitButton>
                </div>
              </ActionForm>
            </Modal>
          }
          bodyClassName="p-0"
        >
          <table className="table">
            <tbody>
              {departments.map((d) => (
                <tr key={d.id}>
                  <td>
                    {d.name}
                    <div className="text-xs text-slate-400">
                      {d.code} · {d._count.users} kullanıcı
                    </div>
                  </td>
                  <td className="text-right">
                    <Modal title={d.name} trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                      <ActionForm action={saveDepartmentAction} className="space-y-3">
                        <input type="hidden" name="id" value={d.id} />
                        <Field label="Ad" required>
                          <input name="name" defaultValue={d.name} required className="input" />
                        </Field>
                        <Field label="Kod" required>
                          <input name="code" defaultValue={d.code} required className="input font-mono" />
                        </Field>
                        <div className="flex justify-end">
                          <SubmitButton>Kaydet</SubmitButton>
                        </div>
                      </ActionForm>
                    </Modal>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
