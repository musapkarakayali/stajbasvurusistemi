import { requirePageUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { CHANNELS, CHANNEL_LABELS, NOTIFICATION_EVENTS } from "@/lib/constants";
import { emailMode } from "@/lib/email";
import { Alert, Badge, Card, Field, PageHeader } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PushPermission } from "@/components/push-permission";
import { changePasswordAction, savePreferencesAction } from "./actions";

export const metadata = { title: "Hesap ve bildirim tercihleri" };

const HINT: Record<string, string> = {
  EMAIL: "Boş bırakılırsa kurumsal e-posta adresiniz kullanılır.",
  TELEGRAM: "Kurumun Telegram botunu başlattıktan sonra size verilen sohbet kimliği.",
  WHATSAPP: "05xx xxx xx xx biçiminde cep telefonu.",
  PUSH: "Tarayıcınızdan izin vermeniz gerekir.",
};

export default async function SettingsPage() {
  const user = await requirePageUser();
  const prefs = await db.notificationPreference.findMany({ where: { userId: user.id } });
  const status: Record<string, { configured: boolean; note: string }> = {
    IN_APP: { configured: true, note: "Her zaman açık" },
    EMAIL: { configured: emailMode() === "smtp", note: emailMode() === "smtp" ? "SMTP yapılandırıldı" : "SMTP yok – simülasyon" },
    TELEGRAM: { configured: !!process.env.TELEGRAM_BOT_TOKEN, note: process.env.TELEGRAM_BOT_TOKEN ? "Bot bağlı" : "Bot anahtarı yok – simülasyon" },
    WHATSAPP: { configured: !!process.env.WHATSAPP_CLOUD_TOKEN, note: process.env.WHATSAPP_CLOUD_TOKEN ? "Cloud API bağlı" : "API anahtarı yok – simülasyon" },
    PUSH: { configured: false, note: "Sistem açıkken tarayıcı bildirimi; sunucu push için VAPID gerekli" },
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Hesap ve bildirim tercihleri" description={user.email} />
      <Card title="Bildirim kanalları" description="Önemli süreç adımlarında hangi kanallardan haber almak istediğinizi seçin.">
        <ActionForm action={savePreferencesAction} className="space-y-4">
          {CHANNELS.map((ch) => {
            const p = prefs.find((x) => x.channel === ch);
            const st = status[ch];
            return (
              <div key={ch} className="rounded-lg border border-slate-200 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input type="checkbox" name={`enabled_${ch}`} value="1" defaultChecked={ch === "IN_APP" || p?.enabled} disabled={ch === "IN_APP"} />
                    {CHANNEL_LABELS[ch]}
                  </label>
                  <Badge tone={st.configured ? "green" : "amber"}>{st.note}</Badge>
                </div>
                {ch !== "IN_APP" && ch !== "PUSH" && (
                  <Field label="Adres" hint={HINT[ch]} className="mt-2">
                    <input name={`address_${ch}`} defaultValue={p?.address ?? ""} className="input" />
                  </Field>
                )}
                {ch === "PUSH" && (
                  <div className="mt-2">
                    <PushPermission />
                  </div>
                )}
              </div>
            );
          })}
          <Alert tone="gray">Anahtarı tanımlı olmayan kanallarda mesaj gerçekte gönderilmez; gönderim kaydına “simüle edildi” olarak yazılır. Başarısız gönderimler kaydedilir ve yönetici tarafından yeniden denenebilir.</Alert>
          <div className="flex justify-end">
            <SubmitButton>Tercihleri kaydet</SubmitButton>
          </div>
        </ActionForm>
      </Card>
      <Card title="Bildirim gönderilen olaylar">
        <div className="flex flex-wrap gap-1.5">
          {Object.values(NOTIFICATION_EVENTS).map((e) => (
            <Badge key={e}>{e}</Badge>
          ))}
        </div>
      </Card>
      <Card title="Parola değiştir">
        <ActionForm action={changePasswordAction} className="grid gap-3 sm:grid-cols-3" resetOnSuccess>
          <Field label="Mevcut parola">
            <input name="current" type="password" required autoComplete="current-password" className="input" />
          </Field>
          <Field label="Yeni parola" hint="En az 10 karakter, harf ve rakam">
            <input name="next" type="password" required autoComplete="new-password" className="input" />
          </Field>
          <Field label="Yeni parola (tekrar)">
            <input name="confirm" type="password" required autoComplete="new-password" className="input" />
          </Field>
          <div className="flex justify-end sm:col-span-3">
            <SubmitButton variant="secondary">Parolayı değiştir</SubmitButton>
          </div>
        </ActionForm>
      </Card>
    </div>
  );
}
