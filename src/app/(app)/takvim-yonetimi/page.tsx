import { Pencil, Plus, Trash2 } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CALENDAR_EVENT_TYPES } from "@/lib/constants";
import { formatTr, toKey } from "@/lib/calendar/engine";
import { getSetting } from "@/lib/settings";
import { Alert, Badge, Card, Field, PageHeader, btnClass } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { dateInput } from "@/lib/format";
import { deleteCalendarEventAction, saveCalendarEventAction, saveCalendarSettingsAction } from "../icerik/actions";

export const metadata = { title: "Takvim yönetimi" };

const DAYS = ["Pazar", "Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi"];

type Ev = { id: string; type: string; title: string; startDate: Date; endDate: Date; isVerified: boolean; source: string | null };

function EventForm({ e }: { e?: Ev }) {
  return (
    <ActionForm action={saveCalendarEventAction} className="space-y-3" resetOnSuccess={!e}>
      {e && <input type="hidden" name="id" value={e.id} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Başlık" required className="sm:col-span-2">
          <input name="title" defaultValue={e?.title} required className="input" />
        </Field>
        <Field label="Tür" required>
          <select name="type" defaultValue={e?.type ?? "HOLIDAY"} className="input">
            {Object.entries(CALENDAR_EVENT_TYPES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Kaynak" hint="örn. Senato kararı, Resmî Gazete">
          <input name="source" defaultValue={e?.source ?? ""} className="input" />
        </Field>
        <Field label="Başlangıç" required>
          <input name="startDate" type="date" defaultValue={dateInput(e?.startDate ?? null)} required className="input" />
        </Field>
        <Field label="Bitiş">
          <input name="endDate" type="date" defaultValue={dateInput(e?.endDate ?? null)} className="input" />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="isVerified" value="1" defaultChecked={e?.isVerified} /> Yetkili tarafından doğrulandı
      </label>
      <div className="flex justify-end">
        <SubmitButton>Kaydet</SubmitButton>
      </div>
    </ActionForm>
  );
}

export default async function CalendarAdmin() {
  await requirePageUser(["COMMISSION", "ADMIN"]);
  const [events, week, notes] = await Promise.all([db.calendarEvent.findMany({ orderBy: { startDate: "asc" } }), getSetting("calendar.workWeek"), getSetting("calendar.notes")]);
  const unverified = events.filter((e) => !e.isVerified).length;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Takvim yönetimi"
        description="Resmî tatiller, sınav dönemleri, staj dönemleri ve son başvuru tarihleri. Tüm tarih hesapları ve chatbot'un tarih yanıtları yalnızca bu kayıtlardan üretilir."
        actions={
          <Modal title="Yeni takvim kaydı" wide trigger={<button className={btnClass("primary")}><Plus className="h-4 w-4" /> Yeni kayıt</button>}>
            <EventForm />
          </Modal>
        }
      />
      {unverified > 0 && <Alert tone="amber">{unverified} kayıt doğrulanmamış (örnek veri). Gerçek kullanımdan önce kurum takvimine göre düzeltilip doğrulanmalıdır. Dinî bayramlar sisteme kendiliğinden eklenmez.</Alert>}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Kayıtlar" className="lg:col-span-2" bodyClassName="p-0">
          <table className="table">
            <thead>
              <tr>
                <th>Tarih</th>
                <th>Başlık</th>
                <th>Tür</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {events.map((e) => (
                <tr key={e.id}>
                  <td className="text-xs whitespace-nowrap">
                    {formatTr(e.startDate)}
                    {toKey(e.endDate) !== toKey(e.startDate) && ` – ${formatTr(e.endDate)}`}
                  </td>
                  <td className="text-sm">
                    {e.title}
                    {e.source && <div className="text-[11px] text-slate-400">{e.source}</div>}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <Badge tone={CALENDAR_EVENT_TYPES[e.type]?.tone}>{CALENDAR_EVENT_TYPES[e.type]?.label}</Badge>
                      {!e.isVerified && <Badge tone="amber">Doğrulanmadı</Badge>}
                    </div>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <div className="flex justify-end gap-1">
                      <Modal title="Kaydı düzenle" wide trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                        <EventForm e={e} />
                      </Modal>
                      <ActionButton action={deleteCalendarEventAction} fields={{ id: e.id }} variant="ghost" confirm={`“${e.title}” silinsin mi?`}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </ActionButton>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="Çalışma haftası" description="İş günü hesaplarında kullanılır. Cumartesi, başvuruda öğrenci seçerse ayrıca eklenir.">
          <ActionForm action={saveCalendarSettingsAction} className="space-y-3">
            <div className="grid grid-cols-2 gap-1">
              {DAYS.map((d, i) => (
                <label key={i} className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="workWeek" value={i} defaultChecked={week.includes(i)} /> {d}
                </label>
              ))}
            </div>
            <Field label="Takvim notu (öğrencilere gösterilir)">
              <textarea name="notes" defaultValue={notes} rows={4} className="input" />
            </Field>
            <div className="flex justify-end">
              <SubmitButton>Kaydet</SubmitButton>
            </div>
          </ActionForm>
        </Card>
      </div>
    </div>
  );
}
