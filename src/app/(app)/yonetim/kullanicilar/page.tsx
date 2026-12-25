import type { Prisma } from "@prisma/client";
import { Plus, Pencil, Search } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ROLES, ROLE_LABELS, type Role } from "@/lib/constants";
import { Badge, Card, Field, PageHeader, Tabs, btnClass } from "@/components/ui";
import { ActionForm, Modal, SubmitButton } from "@/components/forms";
import { fmtDateTime } from "@/lib/format";
import { createUserAction, resetPasswordAction, updateUserAction } from "../actions";

export const metadata = { title: "Kullanıcılar" };

export default async function UsersPage({ searchParams }: { searchParams: Promise<{ rol?: string; q?: string }> }) {
  const me = await requirePageUser(["ADMIN"]);
  const { rol = "all", q } = await searchParams;
  const where: Prisma.UserWhereInput = {
    ...(rol !== "all" ? { role: rol } : {}),
    ...(q ? { OR: [{ email: { contains: q } }, { firstName: { contains: q } }, { lastName: { contains: q } }, { studentProfile: { studentNo: { contains: q } } }] } : {}),
  };
  const [users, counts, advisors] = await Promise.all([
    db.user.findMany({ where, include: { studentProfile: { include: { advisor: true } } }, orderBy: [{ role: "asc" }, { lastName: "asc" }], take: 300 }),
    db.user.groupBy({ by: ["role"], _count: true }),
    db.user.findMany({ where: { role: "ADVISOR", isActive: true }, orderBy: { lastName: "asc" } }),
  ]);
  const AdvisorSelect = ({ value }: { value?: string | null }) => (
    <select name="advisorId" defaultValue={value ?? ""} className="input">
      <option value="">Atanmamış</option>
      {advisors.map((a) => (
        <option key={a.id} value={a.id}>
          {a.title} {a.firstName} {a.lastName}
        </option>
      ))}
    </select>
  );

  return (
    <div>
      <PageHeader
        title="Kullanıcılar ve roller"
        description="Rol yetkileri sunucu tarafında uygulanır. Pasifleştirilen kullanıcının oturumları anında sonlandırılır."
        actions={
          <Modal title="Yeni kullanıcı" wide trigger={<button className={btnClass("primary")}><Plus className="h-4 w-4" /> Yeni kullanıcı</button>}>
            <ActionForm action={createUserAction} className="space-y-3" keepModalOpen>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Ad" required>
                  <input name="firstName" required className="input" />
                </Field>
                <Field label="Soyad" required>
                  <input name="lastName" required className="input" />
                </Field>
                <Field label="E-posta" required>
                  <input name="email" type="email" required className="input" />
                </Field>
                <Field label="Rol" required>
                  <select name="role" className="input">
                    {ROLES.map((r) => (
                      <option key={r} value={r}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Unvan">
                  <input name="title" className="input" placeholder="Doç. Dr." />
                </Field>
                <Field label="Öğrenci no (öğrenci için)">
                  <input name="studentNo" className="input font-mono" />
                </Field>
                <Field label="Danışman (öğrenci için)">
                  <AdvisorSelect />
                </Field>
                <label className="flex items-center gap-2 self-end text-sm">
                  <input type="checkbox" name="isChair" value="1" /> Komisyon başkanı
                </label>
              </div>
              <div className="flex justify-end">
                <SubmitButton>Oluştur</SubmitButton>
              </div>
            </ActionForm>
          </Modal>
        }
      />
      <Tabs
        tabs={[{ key: "all", label: "Tümü", count: counts.reduce((a, b) => a + b._count, 0) }, ...ROLES.map((r) => ({ key: r, label: ROLE_LABELS[r], count: counts.find((c) => c.role === r)?._count ?? 0 }))].map((t) => ({ ...t, href: `/yonetim/kullanicilar?rol=${t.key}` }))}
        active={rol}
      />
      <form className="mb-4 flex gap-2">
        <input type="hidden" name="rol" value={rol} />
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input name="q" defaultValue={q} placeholder="Ad, e-posta veya öğrenci no" className="input pl-9" />
        </div>
        <button className={btnClass("secondary")}>Ara</button>
      </form>
      <Card bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Kullanıcı</th>
                <th>Rol</th>
                <th>Ayrıntı</th>
                <th>Son giriş</th>
                <th>Durum</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className={!u.isActive ? "opacity-50" : ""}>
                  <td>
                    <div className="font-medium">
                      {u.title} {u.firstName} {u.lastName}
                    </div>
                    <div className="text-xs text-slate-400">{u.email}</div>
                  </td>
                  <td>
                    <Badge tone={u.role === "ADMIN" ? "red" : u.role === "COMMISSION" ? "indigo" : u.role === "ADVISOR" ? "teal" : "gray"}>{ROLE_LABELS[u.role as Role]}</Badge>
                    {u.isCommissionChair && <Badge tone="violet" className="ml-1">Başkan</Badge>}
                  </td>
                  <td className="text-xs text-slate-500">{u.studentProfile ? `${u.studentProfile.studentNo}${u.studentProfile.advisor ? ` · danışman: ${u.studentProfile.advisor.lastName}` : ""}` : ""}</td>
                  <td className="text-xs text-slate-500">{u.lastLoginAt ? fmtDateTime(u.lastLoginAt) : "—"}</td>
                  <td>{u.isActive ? <Badge tone="green">Etkin</Badge> : <Badge>Pasif</Badge>}</td>
                  <td className="text-right">
                    <Modal title={`${u.firstName} ${u.lastName}`} trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                      <ActionForm action={updateUserAction} className="space-y-3">
                        <input type="hidden" name="id" value={u.id} />
                        <Field label="Rol">
                          <select name="role" defaultValue={u.role} className="input">
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {ROLE_LABELS[r]}
                              </option>
                            ))}
                          </select>
                        </Field>
                        <Field label="Unvan">
                          <input name="title" defaultValue={u.title ?? ""} className="input" />
                        </Field>
                        {u.studentProfile && (
                          <Field label="Danışman">
                            <AdvisorSelect value={u.studentProfile.advisorId} />
                          </Field>
                        )}
                        <div className="flex gap-4 text-sm">
                          <label className="flex items-center gap-2">
                            <input type="checkbox" name="isActive" value="1" defaultChecked={u.isActive} disabled={u.id === me.id} /> Etkin
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" name="isChair" value="1" defaultChecked={u.isCommissionChair} /> Komisyon başkanı
                          </label>
                        </div>
                        {u.id === me.id && <input type="hidden" name="isActive" value="1" />}
                        <div className="flex justify-end">
                          <SubmitButton>Kaydet</SubmitButton>
                        </div>
                      </ActionForm>
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <ActionForm action={resetPasswordAction} keepModalOpen>
                          <input type="hidden" name="id" value={u.id} />
                          <SubmitButton variant="secondary" size="sm" confirm="Parola sıfırlansın ve tüm oturumlar kapatılsın mı?">
                            Geçici parola üret
                          </SubmitButton>
                        </ActionForm>
                      </div>
                    </Modal>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
