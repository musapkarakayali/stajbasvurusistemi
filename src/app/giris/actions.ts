"use server";

import { headers } from "next/headers";
import { db } from "@/lib/db";
import { createSession, destroySession, verifyPassword } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { homePathFor } from "@/lib/rbac";
import { rateLimit } from "@/lib/rate-limit";
import type { ActionResult } from "@/lib/errors";
import { redirect } from "next/navigation";

export async function loginAction(_: ActionResult<unknown> | null, form: FormData): Promise<ActionResult<unknown>> {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const ip = (await headers()).get("x-forwarded-for") ?? "local";
  if (!rateLimit(`login:${ip}:${email}`, 8, 10 * 60_000)) return { ok: false, error: "Çok fazla deneme yapıldı. Lütfen 10 dakika sonra tekrar deneyiniz." };
  const user = await db.user.findUnique({ where: { email } });
  if (!user || !user.isActive || !(await verifyPassword(password, user.passwordHash))) {
    await audit(user?.id, "auth.loginFailed", "User", user?.id, { email });
    return { ok: false, error: "E-posta veya parola hatalı." };
  }
  await createSession(user.id);
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit(user.id, "auth.login", "User", user.id);
  return { ok: true, data: { redirect: homePathFor(user.role) } };
}

export async function logoutAction() {
  await destroySession();
  redirect("/giris");
}
