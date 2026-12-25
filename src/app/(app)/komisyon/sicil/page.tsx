import type { Prisma } from "@prisma/client";
import { Search, Lock, Upload } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { can } from "@/lib/rbac";
import { db } from "@/lib/db";
import { Alert, Badge, Card, Field, PageHeader, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { FileDrop } from "@/components/file-drop";
import { fileUrl } from "@/components/app-parts";
import { fmtDate, fmtDateTime } from "@/lib/format";
import { archiveSicilAction } from "../actions";

export const metadata = { title: "Sicil fişi arşivi" };

export default async function SicilArchive({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const user = await requirePageUser(["COMMISSION", "ADMIN"]);
  const sp = await searchParams;
  const q = sp.q?.trim();
  const where: Prisma.PersonnelEvaluationFormWhereInput = {
    ...(sp.donem ? { periodId: sp.donem } : {}),
    ...(q
      ? {
          OR: [
            { student: { studentNo: { contains: q } } },
            { student: { user: { firstName: { contains: q } } } },
            { student: { user: { lastName: { contains: q } } } },
            { companyName: { contains: q } },
          ],
        }
      : {}),
  };
  const [records, periods, waiting] = await Promise.all([
    db.personnelEvaluationForm.findMany({ where, include: { student: { include: { user: true } }, period: true }, orderBy: { createdAt: "desc" }, take: 200 }),
    db.internshipPeriod.findMany({ orderBy: { startDate: "desc" } }),
    db.internshipApplication.findMany({
      where: { status: { in: ["INTERNSHIP_ACTIVE", "DIARY_REVIEW", "DIARY_REVISION"] }, sicilFisi: null },
      include: { student: { include: { user: true } }, company: true },
      orderBy: { startDate: "asc" },
    }),
  ]);
  const uploaders = await db.user.findMany({ where: { id: { in: [...new Set(records.map((r) => r.uploadedById))] } }, select: { id: true, firstName: true, lastName: true } });
  const canManage = can(user.role, "sicil.manage");
  const preselect = sp.ogrenci ? waiting.find((w) => w.student.studentNo === sp.ogrenci) : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Sicil fişi dijital arşivi"
        description="Sicil fişi firma tarafından doldurulur ve kapalı, mühürlü zarf içinde staj komisyonuna elden teslim edilir. Yetkili, zarfı teslim aldıktan sonra taranmış halini buraya yükler. Öğrenci yükleme yapamaz ve fişi göremez."
        actions={
          canManage && (
            <Modal title="Sicil fişini arşive ekle" wide trigger={<button className={btnClass("primary")}><Upload className="h-4 w-4" /> Taranmış fişi yükle</button>}>
              <ActionForm action={archiveSicilAction} className="space-y-3" resetOnSuccess>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Öğrenci numarası" required>
                    <input name="studentNo" required defaultValue={preselect?.student.studentNo ?? sp.ogrenci ?? ""} className="input font-mono" list="sicil-waiting" />
                    <datalist id="sicil-waiting">
                      {waiting.map((w) => (
                        <option key={w.id} value={w.student.studentNo}>
                          {w.student.user.firstName} {w.student.user.lastName} – {w.company?.name}
                        </option>
                      ))}
                    </datalist>
                  </Field>
                  <Field label="Elden teslim tarihi" required>
                    <input name="physicalDeliveredAt" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} className="input" />
                  </Field>
                  <Field label="Teslim alan">
                    <input name="receivedByName" defaultValue={`${user.firstName} ${user.lastName}`} className="input" />
                  </Field>
                  <Field label="Not">
                    <input name="note" className="input" placeholder="örn. Zarf mühürlü teslim alındı" />
                  </Field>
                </div>
                <FileDrop name="file" accept=".pdf,.jpg,.jpeg,.png" maxSizeMb={15} label="Taranmış sicil fişi" required />
                <div className="flex justify-end">
                  <SubmitButton>Arşive ekle</SubmitButton>
                </div>
              </ActionForm>
            </Modal>
          )
        }
      />
      <Alert tone="gray" icon={<Lock className="h-4 w-4" />}>
        Erişim yalnızca staj komisyonu ve sistem yöneticisine açıktır; her görüntüleme ve indirme işlem kaydına yazılır. Saklama süresi kurum tarafından belirlenecektir; sistem kayıtları otomatik silmez.
      </Alert>

      {canManage && waiting.length > 0 && (
        <Card title={`Sicil fişi beklenen stajlar (${waiting.length})`} description="Stajı devam eden veya defteri incelenen, henüz sicil fişi arşivlenmemiş öğrenciler">
          <div className="flex flex-wrap gap-2">
            {waiting.map((w) => (
              <a key={w.id} href={`/komisyon/sicil?ogrenci=${w.student.studentNo}`} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs hover:border-brand-300 hover:bg-brand-50">
                <span className="font-medium">{w.student.user.firstName} {w.student.user.lastName}</span> <span className="text-slate-400">{w.student.studentNo}</span>
              </a>
            ))}
          </div>
          {preselect && <p className="mt-3 text-xs text-brand-700">Öğrenci numarası yükleme formuna aktarıldı: “Taranmış fişi yükle” butonunu kullanın.</p>}
        </Card>
      )}

      <form className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input name="q" defaultValue={q} placeholder="Öğrenci no, ad soyad veya firma" className="input pl-9" />
        </div>
        <select name="donem" defaultValue={sp.donem ?? ""} className="input w-auto">
          <option value="">Tüm dönemler</option>
          {periods.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className={btnClass("secondary")}>Ara</button>
      </form>

      <div className="card overflow-x-auto">
        <table className="table">
          <thead>
            <tr>
              <th>Öğrenci</th>
              <th>Firma</th>
              <th>Dönem</th>
              <th>Elden teslim</th>
              <th>Yükleyen / tarih</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {records.map((r) => {
              const up = uploaders.find((u) => u.id === r.uploadedById);
              return (
                <tr key={r.id}>
                  <td>
                    <div className="font-medium">
                      {r.student.user.firstName} {r.student.user.lastName}
                    </div>
                    <div className="text-xs text-slate-400">{r.student.studentNo}</div>
                  </td>
                  <td>{r.companyName}</td>
                  <td className="text-xs">{r.period?.name ?? "—"}</td>
                  <td className="text-xs">
                    {fmtDate(r.physicalDeliveredAt)}
                    {r.receivedByName && <div className="text-slate-400">teslim alan: {r.receivedByName}</div>}
                  </td>
                  <td className="text-xs">
                    {up ? `${up.firstName} ${up.lastName}` : "—"}
                    <div className="text-slate-400">{fmtDateTime(r.createdAt)}</div>
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <a href={fileUrl("sicil", r.id)} target="_blank" rel="noreferrer" className="text-sm text-brand-700 hover:underline">
                      Önizle
                    </a>
                    <span className="mx-1 text-slate-300">|</span>
                    <a href={fileUrl("sicil", r.id, { download: true })} className="text-sm text-brand-700 hover:underline">
                      İndir
                    </a>
                  </td>
                </tr>
              );
            })}
            {records.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400">
                  Kayıt bulunamadı.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
