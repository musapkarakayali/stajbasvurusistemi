import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { db } from "./db";
import { can, type Permission } from "./rbac";
import type { Role } from "./constants";
import { AppError } from "./errors";

export const SESSION_COOKIE = "ssys_session";
const SESSION_DAYS = 7;

const sha256 = (v: string) => crypto.createHash("sha256").update(v).digest("hex");

export async function hashPassword(password: string) {
  return bcrypt.hash(password, 11);
}

export async function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

export async function createSession(userId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const h = await headers();
  await db.session.create({
    data: {
      tokenHash: sha256(token),
      userId,
      expiresAt: new Date(Date.now() + SESSION_DAYS * 86400_000),
      ip: h.get("x-forwarded-for")?.split(",")[0] ?? null,
      userAgent: h.get("user-agent")?.slice(0, 200) ?? null,
    },
  });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export type SessionUser = {
  id: string;
  email: string;
  role: Role;
  firstName: string;
  lastName: string;
  isCommissionChair: boolean;
  departmentId: string | null;
  studentProfileId: string | null;
  studentNo: string | null;
};

export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: { include: { studentProfile: true } } },
  });
  if (!session || session.expiresAt < new Date() || !session.user.isActive) return null;
  const u = session.user;
  return {
    id: u.id,
    email: u.email,
    role: u.role as Role,
    firstName: u.firstName,
    lastName: u.lastName,
    isCommissionChair: u.isCommissionChair,
    departmentId: u.departmentId,
    studentProfileId: u.studentProfile?.id ?? null,
    studentNo: u.studentProfile?.studentNo ?? null,
  };
});

/** Sayfalar için: giriş yoksa giriş ekranına, rol uymuyorsa ana sayfaya yönlendirir. */
export async function requirePageUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/giris");
  if (roles && !roles.includes(user.role)) redirect("/");
  return user;
}

/** Sunucu aksiyonları ve API uçları için: yetkisiz erişimde hata fırlatır. */
export async function requireUser(roles?: Role[]): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("Oturumunuz sona ermiş. Lütfen tekrar giriş yapınız.", 401);
  if (roles && !roles.includes(user.role)) throw new AppError("Bu işlem için yetkiniz bulunmuyor.", 403);
  return user;
}

export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) throw new AppError("Bu işlem için yetkiniz bulunmuyor.", 403);
  return user;
}

export async function requireStudent(): Promise<SessionUser & { studentProfileId: string }> {
  const user = await requireUser(["STUDENT"]);
  if (!user.studentProfileId) throw new AppError("Öğrenci profili bulunamadı.", 403);
  return user as SessionUser & { studentProfileId: string };
}
