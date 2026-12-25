import { requirePageUser } from "@/lib/auth";
import { getAllSettings } from "@/lib/settings";
import { advisorProviders } from "@/lib/services/advisor";
import { llmStatus } from "@/lib/llm";
import { emailMode } from "@/lib/email";
import { Alert, Badge, Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { saveSettingsAction } from "../actions";

export const metadata = { title: "Ayarlar ve entegrasyonlar" };

export default async function SettingsAdmin() {
  await requirePageUser(["ADMIN"]);
  const s = await getAllSettings();
  const llm = llmStatus();
  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader title="Ayarlar ve entegrasyonlar" description="Kurum bilgileri, staj bürosu e-postası, Excel sütunları ve entegrasyon tercihleri. Gizli anahtarlar (.env) bu ekrandan değil sunucu ortamından yönetilir." />
      <ActionForm action={saveSettingsAction} className="space-y-6">
        <Card title="Kurum">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Kurum / fakülte adı">
              <input name="institution.name" defaultValue={s["institution.name"]} className="input" />
            </Field>
            <Field label="Bölüm">
              <input name="institution.department" defaultValue={s["institution.department"]} className="input" />
            </Field>
            <Field label="Komisyon e-postası">
              <input name="commission.chairEmail" type="email" defaultValue={s["commission.chairEmail"]} className="input" />
            </Field>
            <Field label="Yükleme boyut sınırı (MB)">
              <input name="upload.maxSizeMb" type="number" min={1} max={50} defaultValue={s["upload.maxSizeMb"]} className="input" />
            </Field>
          </div>
        </Card>
        <Card title="Staj bürosu e-postası" description={`Gönderim modu: ${emailMode() === "smtp" ? "SMTP" : "simülasyon (SMTP tanımlı değil)"}. Şablonda {{count}} ve {{date}} kullanılabilir.`}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Alıcı adresi" required>
                <input name="bureau.email" type="email" required defaultValue={s["bureau.email"]} className="input" />
              </Field>
              <Field label="Konu şablonu">
                <input name="bureau.subject" defaultValue={s["bureau.subject"]} className="input" />
              </Field>
            </div>
            <Field label="Metin şablonu">
              <textarea name="bureau.body" defaultValue={s["bureau.body"]} rows={6} className="input font-mono text-xs" />
            </Field>
          </div>
        </Card>
        <Card title="Sigorta Excel sütunları" description="Staj bürosunun mevcut şablonundan alınmıştır (docs/referans/sigorta-excel-sablonu.xlsx). Başlıkları büronun talebine göre düzenleyebilirsiniz.">
          <div className="grid gap-2 sm:grid-cols-2">
            {s["insurance.columns"].map((c) => (
              <div key={c.key} className="flex items-center gap-2">
                <input type="checkbox" name={`colOn_${c.key}`} value="1" defaultChecked={c.enabled} aria-label={`${c.header} etkin`} />
                <input name={`col_${c.key}`} defaultValue={c.header} className="input py-1.5 text-xs" />
              </div>
            ))}
          </div>
        </Card>
        <Card title="Danışman aktarımı">
          <Field label="Aktarım hedefi" hint="Online Excel platformu kurumca seçildiğinde ilgili bağlayıcının kimlik bilgileri sunucu ortamına eklenmelidir.">
            <select name="advisor.provider" defaultValue={s["advisor.provider"]} className="input">
              {advisorProviders.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                  {!p.configured ? " – yapılandırılmadı" : ""}
                </option>
              ))}
            </select>
          </Field>
          <p className="mt-2 text-xs text-slate-500">Sütunlar: {s["advisor.columns"].map((c) => c.header).join(", ")}</p>
        </Card>
        <Card title="Chatbot">
          <div className="space-y-3">
            <Field label="Chatbot yanıt eşiği (0,2 – 0,95)" hint="Sorudaki anahtar terimlerin kaynakta karşılanma oranı. Yükseltmek daha az ama daha emin yanıt verir; eşik altı sorular komisyona iletilir.">
              <input name="ai.chatMinScore" type="number" step="0.05" min={0.2} max={0.95} defaultValue={s["ai.chatMinScore"]} className="input w-40" />
            </Field>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              Dil modeli: {llm.enabled ? <Badge tone="green">{llm.provider}</Badge> : <Badge>Kapalı</Badge>}
            </div>
            <Alert tone="gray">
              Dil modeli yalnızca .env ile (LLM_PROVIDER, LLM_BASE_URL, LLM_MODEL) etkinleştirilir. Kurum ağı dışındaki uç noktalar LLM_ALLOW_EXTERNAL=true olmadan çağrılmaz; gerçek kişisel veriyle yurt dışı bulut modelleri kullanılmamalıdır.
            </Alert>
          </div>
        </Card>
        <div className="flex justify-end">
          <SubmitButton>Ayarları kaydet</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
