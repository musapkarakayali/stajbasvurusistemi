import { Plus, Pencil, Download } from "lucide-react";
import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { KNOWLEDGE_KINDS, PORTAL_CATEGORIES } from "@/lib/constants";
import { Alert, Badge, Card, Field, PageHeader, Tabs, btnClass } from "@/components/ui";
import { ActionButton, ActionForm, Modal, SubmitButton } from "@/components/forms";
import { FileDrop } from "@/components/file-drop";
import { fileUrl } from "@/components/app-parts";
import { dateInput, fmtDate } from "@/lib/format";
import { saveAnnouncementAction, saveGuideStepAction, saveKnowledgeAction, setResourceStateAction, toggleApprovedAnswerAction, uploadResourceAction } from "./actions";

export const metadata = { title: "İçerik yönetimi" };

const TABS = [
  { key: "evrak", label: "Evraklar ve form sürümleri" },
  { key: "duyuru", label: "Duyurular" },
  { key: "rehber", label: "17 adımlı rehber" },
  { key: "bilgi", label: "Chatbot bilgi kaynakları" },
];

export default async function ContentPage({ searchParams }: { searchParams: Promise<{ sekme?: string }> }) {
  await requirePageUser(["COMMISSION", "ADMIN"]);
  const { sekme = "evrak" } = await searchParams;
  return (
    <div>
      <PageHeader title="İçerik yönetimi" description="Portalda yayınlanan belgeler, duyurular, rehber ve chatbot'un dayandığı kaynaklar. Değişiklikler anında yayına girer ve işlem kaydına yazılır." />
      <Tabs tabs={TABS.map((t) => ({ ...t, href: `/icerik?sekme=${t.key}` }))} active={sekme} />
      {sekme === "evrak" && <Resources />}
      {sekme === "duyuru" && <Announcements />}
      {sekme === "rehber" && <GuideSteps />}
      {sekme === "bilgi" && <Knowledge />}
    </div>
  );
}

function ResourceForm({ groupKey, title }: { groupKey?: string; title?: string }) {
  return (
    <ActionForm action={uploadResourceAction} className="space-y-3">
      {groupKey && <input type="hidden" name="groupKey" value={groupKey} />}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Başlık" required={!groupKey} className="sm:col-span-2">
          <input name="title" defaultValue={title} className="input" required={!groupKey} />
        </Field>
        <Field label="Sürüm etiketi" required hint="örn. 2027.1 – form üzerindeki sürüm ifadesiyle aynı olmalı">
          <input name="versionLabel" required className="input" />
        </Field>
        <Field label="Form kodu" hint="Form doğrulaması için (örn. SUF-STJ-F01)">
          <input name="formCode" className="input" />
        </Field>
        {!groupKey && (
          <>
            <Field label="Kategori">
              <select name="category" className="input">
                {Object.entries(PORTAL_CATEGORIES).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Hedef">
              <select name="audience" className="input">
                <option value="ALL">Tüm stajlar</option>
                <option value="PAID">Yalnızca ücretli</option>
                <option value="UNPAID">Yalnızca ücretsiz</option>
              </select>
            </Field>
          </>
        )}
        <Field label="Açıklama" className="sm:col-span-2">
          <input name="description" className="input" />
        </Field>
      </div>
      <FileDrop name="file" accept=".pdf,.xlsx,.docx,.png,.jpg,.jpeg" maxSizeMb={25} label="Dosya" compact />
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="makeCurrent" value="1" defaultChecked /> Güncel sürüm olarak yayınla (diğer sürümler “eski” olur)
      </label>
      <div className="flex justify-end">
        <SubmitButton>Kaydet</SubmitButton>
      </div>
    </ActionForm>
  );
}

async function Resources() {
  const all = await db.portalResource.findMany({ orderBy: { createdAt: "desc" } });
  const groups = [...new Set(all.map((r) => r.groupKey))];
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Modal title="Yeni belge ekle" wide trigger={<button className={btnClass("primary")}><Plus className="h-4 w-4" /> Yeni belge</button>}>
          <ResourceForm />
        </Modal>
      </div>
      {groups.map((g) => {
        const items = all.filter((r) => r.groupKey === g);
        const head = items.find((i) => i.isCurrent) ?? items[0];
        return (
          <Card
            key={g}
            title={
              <span className="flex flex-wrap items-center gap-2">
                {head.title} <Badge>{PORTAL_CATEGORIES[head.category] ?? head.category}</Badge>
                {head.audience === "PAID" && <Badge tone="amber">Ücretli</Badge>}
              </span>
            }
            description={head.formCode ? `Form kodu: ${head.formCode}` : undefined}
            actions={
              <Modal title={`Yeni sürüm: ${head.title}`} wide trigger={<button className={btnClass("secondary", "sm")}><Plus className="h-3.5 w-3.5" /> Yeni sürüm</button>}>
                <ResourceForm groupKey={g} title={head.title} />
              </Modal>
            }
            bodyClassName="p-0"
          >
            <table className="table">
              <tbody>
                {items.map((r) => (
                  <tr key={r.id} className={!r.isActive ? "opacity-60" : ""}>
                    <td className="w-28 font-mono text-xs">{r.versionLabel}</td>
                    <td>
                      {r.isCurrent && r.isActive ? <Badge tone="green">Güncel</Badge> : r.isActive ? <Badge>Eski sürüm</Badge> : <Badge tone="red">Pasif</Badge>}
                    </td>
                    <td className="text-xs text-slate-500">{r.fileName ?? "dosya yok"}</td>
                    <td className="text-xs text-slate-400">{fmtDate(r.createdAt)}</td>
                    <td className="text-right whitespace-nowrap">
                      <div className="flex justify-end gap-1">
                        {r.storageKey && (
                          <a href={fileUrl("portal", r.id, { download: true })} className={btnClass("ghost", "sm")}>
                            <Download className="h-3.5 w-3.5" />
                          </a>
                        )}
                        {!(r.isCurrent && r.isActive) && <ActionButton action={setResourceStateAction} fields={{ id: r.id, op: "current" }}>Güncel yap</ActionButton>}
                        {r.isActive ? (
                          <ActionButton action={setResourceStateAction} fields={{ id: r.id, op: "deactivate" }} variant="ghost" confirm="Bu sürüm pasifleştirilsin mi? Öğrenciler artık indiremez.">
                            Pasifleştir
                          </ActionButton>
                        ) : (
                          <ActionButton action={setResourceStateAction} fields={{ id: r.id, op: "activate" }} variant="ghost">
                            Etkinleştir
                          </ActionButton>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        );
      })}
    </div>
  );
}

function AnnouncementForm({ a }: { a?: { id: string; title: string; body: string; isPinned: boolean; isActive: boolean } }) {
  return (
    <ActionForm action={saveAnnouncementAction} className="space-y-3" resetOnSuccess={!a}>
      {a && <input type="hidden" name="id" value={a.id} />}
      <Field label="Başlık" required>
        <input name="title" defaultValue={a?.title} required className="input" />
      </Field>
      <Field label="Metin" required>
        <textarea name="body" defaultValue={a?.body} required rows={5} className="input" />
      </Field>
      <div className="flex gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isPinned" value="1" defaultChecked={a?.isPinned} /> Sabitle
        </label>
        {a && (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="isActive" value="1" defaultChecked={a.isActive} /> Yayında
          </label>
        )}
      </div>
      <div className="flex justify-end">
        <SubmitButton>{a ? "Güncelle" : "Yayınla"}</SubmitButton>
      </div>
    </ActionForm>
  );
}

async function Announcements() {
  const list = await db.announcement.findMany({ orderBy: { publishedAt: "desc" } });
  return (
    <div className="grid gap-6 lg:grid-cols-5">
      <Card title="Yeni duyuru" className="lg:col-span-2">
        <AnnouncementForm />
      </Card>
      <Card title="Duyurular" className="lg:col-span-3" bodyClassName="p-0">
        <ul className="divide-y divide-slate-100">
          {list.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {a.title}
                  {a.isPinned && <Badge tone="blue">Sabit</Badge>}
                  {!a.isActive && <Badge tone="gray">Yayında değil</Badge>}
                </div>
                <p className="line-clamp-2 text-xs text-slate-500">{a.body}</p>
              </div>
              <Modal title="Duyuruyu düzenle" trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                <AnnouncementForm a={a} />
              </Modal>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

async function GuideSteps() {
  const steps = await db.guideStep.findMany({ orderBy: { stepNo: "asc" } });
  return (
    <Card bodyClassName="p-0">
      <ul className="divide-y divide-slate-100">
        {steps.map((s) => (
          <li key={s.id} className="flex items-start gap-3 px-5 py-3">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700">{s.stepNo}</span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-medium">
                {s.title}
                {s.isPlaceholder && <Badge tone="amber">Yer tutucu</Badge>}
                {!s.isActive && <Badge>Gizli</Badge>}
                {s.imageKey && <Badge tone="blue">Görsel var</Badge>}
              </div>
              <p className="line-clamp-1 text-xs text-slate-500">{s.description}</p>
            </div>
            <Modal title={`Adım ${s.stepNo}`} wide trigger={<button className={btnClass("secondary", "sm")}><Pencil className="h-3.5 w-3.5" /> Düzenle</button>}>
              <ActionForm action={saveGuideStepAction} className="space-y-3">
                <input type="hidden" name="id" value={s.id} />
                <Field label="Başlık" required>
                  <input name="title" defaultValue={s.title} required className="input" />
                </Field>
                <Field label="Açıklama">
                  <textarea name="description" defaultValue={s.description ?? ""} rows={5} className="input" />
                </Field>
                <FileDrop name="image" accept=".png,.jpg,.jpeg" maxSizeMb={8} label="İnfografik görseli (isteğe bağlı)" compact />
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" name="isActive" value="1" defaultChecked={s.isActive} /> Portalda göster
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
  );
}

function KnowledgeForm({ d }: { d?: { id: string; title: string; kind: string; content: string; sourceUrl: string | null; version: string | null; effectiveDate: Date | null; isActive: boolean } }) {
  const imported = d?.id.startsWith("civa-sss-");
  return (
    <ActionForm action={saveKnowledgeAction} className="space-y-3">
      {d && <input type="hidden" name="id" value={d.id} />}
      {imported && <Alert tone="amber">Bu yanıt Bilgisayar Mühendisliği SSS sayfasından özetlendi. Su Ürünleri için süreleri ve teslim koşullarını doğrulayın. Onay kutusu işaretlenmeden öğrencilere gösterilmez.</Alert>}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Başlık" required className="sm:col-span-2">
          <input name="title" defaultValue={d?.title} required className="input" />
        </Field>
        <Field label="Tür">
          <select name="kind" defaultValue={d?.kind ?? "GUIDELINE"} className="input">
            {Object.entries(KNOWLEDGE_KINDS).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Sürüm">
          <input name="version" defaultValue={d?.version ?? ""} className="input" />
        </Field>
        <Field label="Yürürlük tarihi">
          <input name="effectiveDate" type="date" defaultValue={dateInput(d?.effectiveDate ?? null)} className="input" />
        </Field>
        <Field label="Kaynak bağlantısı">
          <input name="sourceUrl" defaultValue={d?.sourceUrl ?? ""} className="input" placeholder="https://" />
        </Field>
      </div>
      <Field label="İçerik" required hint="Maddeleri boş satırla ayırın ve 'Madde 5 – ...' biçiminde başlatın; chatbot yanıtlarında madde numarası kaynak olarak gösterilir.">
        <textarea name="content" defaultValue={d?.content} required rows={12} className="input font-mono text-xs" />
      </Field>
      {d && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="isActive" value="1" defaultChecked={d.isActive} /> {imported ? "Su Ürünleri için doğruladım. Yanıtı chatbot ve SSS sayfasında yayımla." : "Chatbot bu kaynağı kullansın"}
        </label>
      )}
      <div className="flex justify-end">
        <SubmitButton>Kaydet ve dizinle</SubmitButton>
      </div>
    </ActionForm>
  );
}

async function Knowledge() {
  const [docs, answers] = await Promise.all([db.knowledgeDocument.findMany({ include: { _count: { select: { chunks: true } } }, orderBy: { updatedAt: "desc" } }), db.approvedAnswer.findMany({ orderBy: { updatedAt: "desc" } })]);
  return (
    <div className="space-y-6">
      {docs.some(d=>d.id.startsWith("civa-sss-") && !d.isActive) && (
        <Card title={`İnceleme bekleyen soru-cevaplar · ${docs.filter(d=>d.id.startsWith("civa-sss-") && !d.isActive).length}`}
          description="Balıkesir Üniversitesi Bilgisayar Mühendisliği · Öğrenciler bu taslakları göremez.">
          <a href="https://staj.civa.gen.tr/bilgi" target="_blank" rel="noreferrer" className="text-sm text-brand-700 underline">Kaynak sayfayı aç ↗</a>
          <div className="mt-3 divide-y divide-slate-100">
            {docs.filter(d=>d.id.startsWith("civa-sss-") && !d.isActive).map(d=>
              <div key={d.id} className="flex flex-wrap items-start gap-3 py-4">
                <div className="min-w-56 flex-1"><h3 className="text-sm font-semibold">{d.title}</h3>
                  <p className="mt-1 text-sm text-slate-600">{d.content}</p></div>
                <Modal title="Yanıtı incele" wide trigger={<button className={btnClass("secondary","sm")}>İncele ve düzenle</button>}>
                  <KnowledgeForm d={d} />
                </Modal>
              </div>)}
          </div>
        </Card>
      )}
      <Card
        title="Kaynak belgeler"
        description="Chatbot yalnızca bu kaynaklardaki ve onaylı yanıtlardaki bilgiye dayanarak cevap verir."
        actions={
          <Modal title="Yeni kaynak" wide trigger={<button className={btnClass("primary", "sm")}><Plus className="h-3.5 w-3.5" /> Yeni kaynak</button>}>
            <KnowledgeForm />
          </Modal>
        }
        bodyClassName="p-0"
      >
        <table className="table">
          <thead>
            <tr>
              <th>Başlık</th>
              <th>Tür</th>
              <th>Parça</th>
              <th>Durum</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {docs.filter(d=>!d.id.startsWith("civa-sss-") || d.isActive).map((d) => (
              <tr key={d.id}>
                <td className="font-medium">
                  {d.title}
                  {d.version && <span className="ml-1 text-xs text-slate-400">({d.version})</span>}
                </td>
                <td className="text-xs">{KNOWLEDGE_KINDS[d.kind] ?? d.kind}</td>
                <td>{d._count.chunks}</td>
                <td>
                  {d.isPlaceholder ? <Badge tone="amber">Yer tutucu</Badge> : d.isActive ? <Badge tone="green">Etkin</Badge> : <Badge>Pasif</Badge>}
                </td>
                <td className="text-right">
                  <Modal title="Kaynağı düzenle" wide trigger={<button className={btnClass("ghost", "sm")}><Pencil className="h-3.5 w-3.5" /></button>}>
                    <KnowledgeForm d={d} />
                  </Modal>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <Card title="Onaylı soru-cevap havuzu" description="Yalnızca chatbot inceleme ekranında yetkili kişi açıkça işaretlediğinde eklenir." bodyClassName="p-0">
        <ul className="divide-y divide-slate-100">
          {answers.map((a) => (
            <li key={a.id} className="flex items-start justify-between gap-3 px-5 py-3">
              <div className="min-w-0">
                <div className="text-sm font-medium">{a.question}</div>
                <p className="line-clamp-2 text-xs text-slate-500">{a.answer}</p>
              </div>
              <ActionButton action={toggleApprovedAnswerAction} fields={{ id: a.id }} variant={a.isActive ? "ghost" : "secondary"}>
                {a.isActive ? "Havuzdan çıkar" : "Yeniden etkinleştir"}
              </ActionButton>
            </li>
          ))}
          {answers.length === 0 && <li className="px-5 py-4 text-sm text-slate-400">Havuz boş.</li>}
        </ul>
      </Card>
    </div>
  );
}
