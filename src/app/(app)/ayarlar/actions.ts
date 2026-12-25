"use server";

import { db } from "@/lib/db";
import { hashPassword, requireUser, verifyPassword } from "@/lib/auth";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { CHANNELS } from "@/lib/constants";
import { isValidEmail, normalizePhone } from "@/lib/validators";

type R = Promise<ActionResult<unknown>>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

export async function savePreferencesAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireUser();
    for (const ch of CHANNELS) {
      const enabled = ch === "IN_APP" ? true : str(f, `enabled_${ch}`) === "1";
      let address = str(f, `address_${ch}`) || null;
      if (enabled && address) {
        if (ch === "EMAIL" && !isValidEmail(address)) throw new AppError("Bildirim e-posta adresi geçerli değil.");
        if (ch === "WHATSAPP") {
          const p = normalizePhone(address);
          if (!p) throw new AppError("WhatsApp için geçerli bir telefon numarası giriniz.");
          address = "90" + p.slice(1);
        }
        if (ch === "TELEGRAM" && !/^-?\d{5,15}$/.test(address)) throw new AppError("Telegram sohbet kimliği yalnızca rakamlardan oluşmalıdır.");
      }
      if (enabled && !address && (ch === "TELEGRAM" || ch === "WHATSAPP")) throw new AppError(`${ch === "TELEGRAM" ? "Telegram sohbet kimliği" : "WhatsApp numarası"} girilmeden kanal açılamaz.`);
      await db.notificationPreference.upsert({
        where: { userId_channel: { userId: user.id, channel: ch } },
        create: { userId: user.id, channel: ch, enabled, address },
        update: { enabled, address },
      });
    }
    await audit(user.id, "preferences.update", "User", user.id);
  }, "Bildirim tercihleriniz kaydedildi.");
}

export async function changePasswordAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requireUser();
    const current = String(f.get("current") ?? "");
    const next = String(f.get("next") ?? "");
    if (next.length < 10 || !/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(next) || !/\d/.test(next)) throw new AppError("Yeni parola en az 10 karakter olmalı, harf ve rakam içermelidir.");
    if (next !== String(f.get("confirm") ?? "")) throw new AppError("Yeni parolalar eşleşmiyor.");
    const u = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(current, u.passwordHash))) throw new AppError("Mevcut parola hatalı.");
    await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
    await audit(user.id, "auth.passwordChange", "User", user.id);
  }, "Parolanız değiştirildi.");
}

export async function markAllReadAction(): R {
  return runAction(async () => {
    const user = await requireUser();
    await db.notification.updateMany({ where: { userId: user.id, readAt: null }, data: { readAt: new Date() } });
  }, "Tüm bildirimler okundu olarak işaretlendi.");
}
