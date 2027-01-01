"use server";

import { demoRoles, publicDemo } from "@/lib/demo-roles";
import crypto from "node:crypto";
import { db } from "@/lib/db";
import { hashPassword, requirePermission } from "@/lib/auth";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { audit } from "@/lib/audit";
import { ROLES } from "@/lib/constants";
import { getSetting, setSetting, type ExportColumn } from "@/lib/settings";
import { isValidEmail } from "@/lib/validators";
import { retryDelivery } from "@/lib/notify";
import { drainQueue } from "@/lib/jobs";
import { advisorProviders } from "@/lib/services/advisor";

type R = Promise<ActionResult<unknown>>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

const tempPassword = () => crypto.randomBytes(9).toString("base64url") + "7a";

export async function createUserAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("users.manage");
    const email = str(f, "email").toLowerCase();
    const role = str(f, "role");
    if (!isValidEmail(email)) throw new AppError("Geçerli bir e-posta giriniz.");
    if (!(ROLES as readonly string[]).includes(role)) throw new AppError("Geçersiz rol.");
    if (await db.user.findUnique({ where: { email } })) throw new AppError("Bu e-posta ile kayıtlı kullanıcı var.");
    const studentNo = str(f, "studentNo");
    if (role === "STUDENT" && !studentNo) throw new AppError("Öğrenci için öğrenci numarası zorunludur.");
    if (studentNo && (await db.studentProfile.findUnique({ where: { studentNo } }))) throw new AppError("Bu öğrenci numarası kayıtlı.");
    const pwd = tempPassword();
    const dept = await db.department.findFirst();
    const u = await db.user.create({
      data: {
        email,
        role,
        firstName: str(f, "firstName"),
        lastName: str(f, "lastName"),
        title: str(f, "title") || null,
        isCommissionChair: role === "COMMISSION" && str(f, "isChair") === "1",
        passwordHash: await hashPassword(pwd),
        departmentId: dept?.id,
        ...(role === "STUDENT" ? { studentProfile: { create: { studentNo, advisorId: str(f, "advisorId") || null } } } : {}),
      },
    });
    await db.notificationPreference.create({ data: { userId: u.id, channel: "IN_APP", enabled: true } });
    await audit(admin.id, "user.create", "User", u.id, { role });
    return { ok: true as const, message: `Kullanıcı oluşturuldu. Geçici parola: ${pwd}\n(Bu parola yalnızca bir kez gösterilir; kullanıcıya güvenli kanaldan iletiniz.)` };
  });
}

export async function updateUserAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("users.manage");
    const id = str(f, "id");
    const role = str(f, "role");
    if (!(ROLES as readonly string[]).includes(role)) throw new AppError("Geçersiz rol.");
    if (id === admin.id && role !== "ADMIN") throw new AppError("Kendi yönetici rolünüzü kaldıramazsınız.");
    const isActive = str(f, "isActive") === "1";
    if (id === admin.id && !isActive) throw new AppError("Kendi hesabınızı pasifleştiremezsiniz.");
    if (publicDemo) {
      const old = await db.user.findUniqueOrThrow({where:{id}});
      if (demoRoles.some(r=>r[2]===old.email) && (!isActive || old.role!==role || (old.isCommissionChair && str(f,"isChair")!=="1")))
        throw new AppError("Rol seçiminde kullanılan örnek hesaplar kapatılamaz veya başka role taşınamaz.");
    }
    const u = await db.user.update({ where: { id }, data: { role, isActive, isCommissionChair: role === "COMMISSION" && str(f, "isChair") === "1", title: str(f, "title") || null } });
    if (!isActive) await db.session.deleteMany({ where: { userId: id } });
    const advisorId = str(f, "advisorId");
    if (f.has("advisorId")) await db.studentProfile.updateMany({ where: { userId: id }, data: { advisorId: advisorId || null } });
    await audit(admin.id, "user.update", "User", u.id, { role, isActive });
  }, "Kullanıcı güncellendi.");
}

export async function resetPasswordAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("users.manage");
    const pwd = tempPassword();
    const id = str(f, "id");
    await db.user.update({ where: { id }, data: { passwordHash: await hashPassword(pwd) } });
    await db.session.deleteMany({ where: { userId: id } });
    await audit(admin.id, "user.passwordReset", "User", id);
    return { ok: true as const, message: `Yeni geçici parola: ${pwd}` };
  });
}

export async function saveDepartmentAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("settings.manage");
    const id = str(f, "id");
    const data = { name: str(f, "name"), code: str(f, "code").toUpperCase() };
    if (!data.name || !data.code) throw new AppError("Ad ve kod zorunludur.");
    if (id) await db.department.update({ where: { id }, data });
    else {
      const fac = await db.faculty.findFirstOrThrow();
      await db.department.create({ data: { ...data, facultyId: fac.id } });
    }
    await audit(admin.id, "department.save", "Department", id || data.code);
  }, "Bölüm kaydedildi.");
}

export async function savePeriodAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("settings.manage");
    const id = str(f, "id");
    const data = { name: str(f, "name"), startDate: new Date(str(f, "startDate") + "T00:00:00Z"), endDate: new Date(str(f, "endDate") + "T00:00:00Z"), isActive: str(f, "isActive") === "1" || !id };
    if (!data.name || Number.isNaN(data.startDate.getTime()) || Number.isNaN(data.endDate.getTime()) || data.endDate < data.startDate) throw new AppError("Dönem adı ve tarihleri kontrol ediniz.");
    if (id) await db.internshipPeriod.update({ where: { id }, data });
    else await db.internshipPeriod.create({ data });
    await audit(admin.id, "period.save", "InternshipPeriod", id || data.name);
  }, "Dönem kaydedildi.");
}

export async function saveTypeAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("settings.manage");
    const id = str(f, "id");
    const days = str(f, "requiredWorkDays");
    const data = {
      name: str(f, "name"),
      description: str(f, "description") || null,
      requiredWorkDays: days ? Number(days) : null,
      ruleSource: str(f, "ruleSource") || null,
      isActive: str(f, "isActive") === "1" || !id,
    };
    if (!data.name) throw new AppError("Ad zorunludur.");
    if (data.requiredWorkDays !== null && (!Number.isInteger(data.requiredWorkDays) || data.requiredWorkDays < 1 || data.requiredWorkDays > 200)) throw new AppError("İş günü 1–200 arasında tam sayı olmalıdır.");
    if (id) await db.internshipType.update({ where: { id }, data });
    else await db.internshipType.create({ data: { ...data, code: str(f, "code").toUpperCase() || `STAJ${Date.now() % 1000}` } });
    await audit(admin.id, "internshipType.save", "InternshipType", id || data.name, { requiredWorkDays: data.requiredWorkDays });
  }, "Staj türü kaydedildi.");
}

export async function saveSettingsAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("settings.manage");
    const bureau = str(f, "bureau.email");
    if (!isValidEmail(bureau)) throw new AppError("Staj bürosu e-posta adresi geçerli değil.");
    const chair = str(f, "commission.chairEmail");
    if (chair && !isValidEmail(chair)) throw new AppError("Komisyon e-posta adresi geçerli değil.");
    const provider = str(f, "advisor.provider");
    if (!advisorProviders.some((p) => p.id === provider)) throw new AppError("Geçersiz aktarım sağlayıcısı.");
    const minScore = Number(str(f, "ai.chatMinScore"));
    if (!(minScore >= 0.2 && minScore <= 0.95)) throw new AppError("Chatbot eşik değeri 0,2 ile 0,95 arasında olmalıdır.");
    const maxSize = Number(str(f, "upload.maxSizeMb"));
    if (!(maxSize >= 1 && maxSize <= 50)) throw new AppError("Dosya boyutu sınırı 1–50 MB arasında olmalıdır.");
    const cols = await getSetting("insurance.columns");
    const insurance: ExportColumn[] = cols.map((c) => ({ key: c.key, header: str(f, `col_${c.key}`) || c.header, enabled: str(f, `colOn_${c.key}`) === "1" }));
    if (!insurance.some((c) => c.enabled)) throw new AppError("En az bir sigorta Excel sütunu etkin olmalıdır.");
    await Promise.all([
      setSetting("institution.name", str(f, "institution.name"), admin.id),
      setSetting("institution.department", str(f, "institution.department"), admin.id),
      setSetting("bureau.email", bureau, admin.id),
      setSetting("bureau.subject", str(f, "bureau.subject"), admin.id),
      setSetting("bureau.body", String(f.get("bureau.body") ?? ""), admin.id),
      setSetting("commission.chairEmail", chair, admin.id),
      setSetting("advisor.provider", provider, admin.id),
      setSetting("ai.chatMinScore", minScore, admin.id),
      setSetting("upload.maxSizeMb", maxSize, admin.id),
      setSetting("insurance.columns", insurance, admin.id),
    ]);
    await audit(admin.id, "settings.update", "SystemSetting", "*");
  }, "Ayarlar kaydedildi.");
}

export async function retryDeliveryAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("logs.view");
    const r = await retryDelivery(str(f, "id"));
    if (!r) throw new AppError("Bu gönderim yeniden denenemez (adres veya adaptör yok).");
    await audit(admin.id, "delivery.retry", "NotificationDelivery", r.id, { status: r.status });
    return { ok: true as const, message: `Yeniden denendi: ${r.status}` };
  });
}

export async function retryJobAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const admin = await requirePermission("logs.view");
    const job = await db.job.findUniqueOrThrow({ where: { id: str(f, "id") } });
    if (job.status !== "FAILED") throw new AppError("Yalnızca başarısız işler yeniden denenebilir.");
    await db.job.update({ where: { id: job.id }, data: { status: "QUEUED", attempts: 0, runAt: new Date(), lockedAt: null, finishedAt: null } });
    void drainQueue(20);
    await audit(admin.id, "job.retry", "Job", job.id);
  }, "İş yeniden kuyruğa alındı.");
}
