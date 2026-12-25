import { db } from "./db";
import { sendEmail } from "./email";
import type { Channel } from "./constants";

/**
 * Çok kanallı bildirim servisi.
 * Uygulama içi bildirim her zaman kaydedilir. Diğer kanallar kullanıcının tercihine göre
 * adaptörler üzerinden gönderilir. API anahtarı olmayan kanallar SIMULATED olarak kaydedilir;
 * gerçek gönderim yapılmış gibi gösterilmez.
 */
type DeliveryResult = { status: "SENT" | "SIMULATED" | "FAILED" | "SKIPPED"; provider: string; error?: string };

interface ChannelAdapter {
  send(to: string, title: string, body: string, link?: string | null): Promise<DeliveryResult>;
}

const appUrl = () => process.env.APP_URL || "http://localhost:3000";

const adapters: Record<Exclude<Channel, "IN_APP">, ChannelAdapter> = {
  EMAIL: {
    async send(to, title, body, link) {
      const r = await sendEmail({ to, subject: `[Staj Sistemi] ${title}`, text: `${body}\n\nAyrıntılar için sisteme giriş yapınız: ${appUrl()}${link ?? ""}`, relatedType: "notification" });
      return { status: r.status, provider: r.provider, error: r.error };
    },
  },
  TELEGRAM: {
    async send(to, title, body) {
      const token = process.env.TELEGRAM_BOT_TOKEN;
      if (!token) return { status: "SIMULATED", provider: "telegram-demo" };
      try {
        const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ chat_id: to, text: `${title}\n${body}` }),
        });
        if (!res.ok) throw new Error(`Telegram HTTP ${res.status}`);
        return { status: "SENT", provider: "telegram-bot-api" };
      } catch (e) {
        return { status: "FAILED", provider: "telegram-bot-api", error: (e as Error).message };
      }
    },
  },
  WHATSAPP: {
    async send(to, title, body) {
      const token = process.env.WHATSAPP_CLOUD_TOKEN;
      const phoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
      if (!token || !phoneId) return { status: "SIMULATED", provider: "whatsapp-demo" };
      try {
        const res = await fetch(`https://graph.facebook.com/v20.0/${phoneId}/messages`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
          body: JSON.stringify({ messaging_product: "whatsapp", to, type: "text", text: { body: `${title}\n${body}` } }),
        });
        if (!res.ok) throw new Error(`WhatsApp HTTP ${res.status}`);
        return { status: "SENT", provider: "whatsapp-cloud-api" };
      } catch (e) {
        return { status: "FAILED", provider: "whatsapp-cloud-api", error: (e as Error).message };
      }
    },
  },
  PUSH: {
    async send() {
      // PWA bildirimi için VAPID anahtarları ve web-push sağlayıcısı kurum sunucusunda yapılandırılmalıdır.
      return { status: "SIMULATED", provider: "web-push-demo" };
    },
  },
};

export async function notify(userId: string, event: string, title: string, body: string, link?: string) {
  const n = await db.notification.create({ data: { userId, event, title, body, link } });
  const [prefs, user] = await Promise.all([db.notificationPreference.findMany({ where: { userId, enabled: true } }), db.user.findUnique({ where: { id: userId } })]);
  for (const p of prefs) {
    if (p.channel === "IN_APP") continue;
    const adapter = adapters[p.channel as Exclude<Channel, "IN_APP">];
    if (!adapter) continue;
    const to = p.address || (p.channel === "EMAIL" ? user?.email : null);
    let r: DeliveryResult;
    if (!to) r = { status: "SKIPPED", provider: p.channel.toLowerCase(), error: "Kanal adresi tanımlı değil" };
    else {
      try {
        r = await adapter.send(to, title, body, link);
      } catch (e) {
        r = { status: "FAILED", provider: p.channel.toLowerCase(), error: (e as Error).message };
      }
    }
    await db.notificationDelivery.create({ data: { notificationId: n.id, channel: p.channel, status: r.status, provider: r.provider, error: r.error } });
  }
  return n;
}

export async function notifyRole(role: string, event: string, title: string, body: string, link?: string) {
  const users = await db.user.findMany({ where: { role, isActive: true }, select: { id: true } });
  for (const u of users) await notify(u.id, event, title, body, link);
}

export async function retryDelivery(deliveryId: string) {
  const d = await db.notificationDelivery.findUnique({ where: { id: deliveryId }, include: { notification: true } });
  if (!d || d.status !== "FAILED") return null;
  const pref = await db.notificationPreference.findFirst({ where: { userId: d.notification.userId, channel: d.channel } });
  const user = await db.user.findUnique({ where: { id: d.notification.userId } });
  const to = pref?.address || (d.channel === "EMAIL" ? user?.email : null);
  const adapter = adapters[d.channel as Exclude<Channel, "IN_APP">];
  if (!to || !adapter) return null;
  const r = await adapter.send(to, d.notification.title, d.notification.body, d.notification.link);
  return db.notificationDelivery.update({ where: { id: d.id }, data: { status: r.status, error: r.error ?? null, attempts: d.attempts + 1 } });
}
