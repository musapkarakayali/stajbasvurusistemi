"use server";

import { db } from "@/lib/db";
import { requirePermission } from "@/lib/auth";
import { AppError, runAction, type ActionResult } from "@/lib/errors";
import { fileFromForm, newKey, storage, validateUpload } from "@/lib/storage";
import { audit } from "@/lib/audit";
import { reindexKnowledgeDocument } from "@/lib/chat/knowledge";
import { setSetting } from "@/lib/settings";
import { CALENDAR_EVENT_TYPES } from "@/lib/constants";

type R = Promise<ActionResult<unknown>>;
const str = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const bool = (f: FormData, k: string) => str(f, k) === "1" || str(f, k) === "on";

// ------------------------------------------------------------------ Duyurular
export async function saveAnnouncementAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const id = str(f, "id");
    const data = { title: str(f, "title"), body: str(f, "body"), isPinned: bool(f, "isPinned"), isActive: id ? bool(f, "isActive") : true };
    if (data.title.length < 3 || data.body.length < 3) throw new AppError("Başlık ve metin girilmelidir.");
    const a = id ? await db.announcement.update({ where: { id }, data }) : await db.announcement.create({ data: { ...data, createdById: user.id } });
    await audit(user.id, id ? "announcement.update" : "announcement.create", "Announcement", a.id);
  }, "Duyuru kaydedildi.");
}

// ------------------------------------------------------------------ Portal belgeleri ve form sürümleri
export async function uploadResourceAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const groupKey = str(f, "groupKey") || str(f, "title").toLocaleLowerCase("tr-TR").replace(/[^a-z0-9ğüşıöç]+/g, "-").slice(0, 40);
    const existing = await db.portalResource.findFirst({ where: { groupKey }, orderBy: { createdAt: "desc" } });
    const title = str(f, "title") || existing?.title;
    const versionLabel = str(f, "versionLabel");
    if (!title || !versionLabel) throw new AppError("Başlık ve sürüm etiketi zorunludur.");
    const file = await fileFromForm(f, "file");
    let fileData: { storageKey: string; fileName: string; mimeType: string } | Record<string, never> = {};
    if (file) {
      const mimeType = validateUpload(file.name, file.data, ".pdf,.xlsx,.docx,.png,.jpg,.jpeg", 25);
      const key = newKey("portal", file.name);
      await storage.put(key, file.data);
      fileData = { storageKey: key, fileName: file.name, mimeType };
    }
    const makeCurrent = bool(f, "makeCurrent");
    if (makeCurrent) await db.portalResource.updateMany({ where: { groupKey }, data: { isCurrent: false } });
    const r = await db.portalResource.create({
      data: {
        groupKey,
        title,
        category: str(f, "category") || existing?.category || "INFO",
        audience: str(f, "audience") || existing?.audience || "ALL",
        description: str(f, "description") || existing?.description || null,
        versionLabel,
        formCode: str(f, "formCode") || existing?.formCode || null,
        isCurrent: makeCurrent,
        isActive: true,
        createdById: user.id,
        ...fileData,
      },
    });
    await audit(user.id, "portal.upload", "PortalResource", r.id, { groupKey, versionLabel, makeCurrent });
  }, "Belge sürümü eklendi.");
}

export async function setResourceStateAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const r = await db.portalResource.findUniqueOrThrow({ where: { id: str(f, "id") } });
    const op = str(f, "op");
    if (op === "current") {
      await db.portalResource.updateMany({ where: { groupKey: r.groupKey }, data: { isCurrent: false } });
      await db.portalResource.update({ where: { id: r.id }, data: { isCurrent: true, isActive: true } });
    } else if (op === "deactivate") {
      await db.portalResource.update({ where: { id: r.id }, data: { isActive: false, isCurrent: false } });
    } else if (op === "activate") {
      await db.portalResource.update({ where: { id: r.id }, data: { isActive: true } });
    } else throw new AppError("Geçersiz işlem.");
    await audit(user.id, `portal.${op}`, "PortalResource", r.id);
  }, "Güncellendi.");
}

// ------------------------------------------------------------------ Rehber adımları
export async function saveGuideStepAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const id = str(f, "id");
    const image = await fileFromForm(f, "image");
    let imageKey: string | undefined;
    if (image) {
      validateUpload(image.name, image.data, ".png,.jpg,.jpeg", 8);
      imageKey = newKey("guide", image.name);
      await storage.put(imageKey, image.data);
    }
    await db.guideStep.update({ where: { id }, data: { title: str(f, "title"), description: str(f, "description") || null, isActive: bool(f, "isActive"), isPlaceholder: false, ...(imageKey ? { imageKey } : {}) } });
    await audit(user.id, "guide.update", "GuideStep", id);
  }, "Adım güncellendi.");
}

// ------------------------------------------------------------------ Chatbot bilgi kaynakları
export async function saveKnowledgeAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const id = str(f, "id");
    const effective = str(f, "effectiveDate");
    const data = {
      title: str(f, "title"),
      kind: str(f, "kind") || "GUIDELINE",
      content: str(f, "content"),
      sourceUrl: str(f, "sourceUrl") || null,
      version: str(f, "version") || null,
      effectiveDate: effective ? new Date(effective + "T00:00:00Z") : null,
      isActive: id ? bool(f, "isActive") : true,
      isPlaceholder: false,
    };
    if (data.title.length < 3 || data.content.length < 20) throw new AppError("Başlık ve en az 20 karakterlik içerik girilmelidir.");
    const doc = id ? await db.knowledgeDocument.update({ where: { id }, data }) : await db.knowledgeDocument.create({ data });
    const n = await reindexKnowledgeDocument(doc.id);
    await audit(user.id, id ? "knowledge.update" : "knowledge.create", "KnowledgeDocument", doc.id, { chunks: n, isActive: doc.isActive, sourceUrl: doc.sourceUrl });
    return { ok: true as const, message: !doc.isActive ? "Taslak kaydedildi. Öğrencilere yayımlanmadı." : `Kaynak kaydedildi ve ${n} parçaya bölünerek chatbot dizinine eklendi.` };
  });
}

export async function toggleApprovedAnswerAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("content.manage");
    const a = await db.approvedAnswer.findUniqueOrThrow({ where: { id: str(f, "id") } });
    await db.approvedAnswer.update({ where: { id: a.id }, data: { isActive: !a.isActive } });
    await audit(user.id, "approvedAnswer.toggle", "ApprovedAnswer", a.id, { isActive: !a.isActive });
  }, "Güncellendi.");
}

// ------------------------------------------------------------------ Kontrol kuralları
export async function saveDiaryCriterionAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("rules.manage");
    const id = str(f, "id");
    const data = { name: str(f, "name"), description: str(f, "description") || null, isActive: id ? bool(f, "isActive") : true };
    if (!data.name) throw new AppError("Kriter adı zorunludur.");
    const c = id ? await db.diaryCriterion.update({ where: { id }, data }) : await db.diaryCriterion.create({ data: { ...data, sortOrder: 100 } });
    await audit(user.id, "diaryCriterion.save", "DiaryCriterion", c.id);
  }, "Defter kriteri kaydedildi.");
}

// ------------------------------------------------------------------ Takvim
export async function saveCalendarEventAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("calendar.manage");
    const id = str(f, "id");
    const start = str(f, "startDate");
    const end = str(f, "endDate") || start;
    const type = str(f, "type");
    if (!CALENDAR_EVENT_TYPES[type]) throw new AppError("Geçersiz etkinlik türü.");
    if (!start || end < start) throw new AppError("Tarihleri kontrol ediniz.");
    const data = { type, title: str(f, "title"), startDate: new Date(start + "T00:00:00Z"), endDate: new Date(end + "T00:00:00Z"), isVerified: bool(f, "isVerified"), source: str(f, "source") || null };
    if (!data.title) throw new AppError("Başlık zorunludur.");
    const e = id ? await db.calendarEvent.update({ where: { id }, data }) : await db.calendarEvent.create({ data });
    await audit(user.id, id ? "calendar.update" : "calendar.create", "CalendarEvent", e.id, { verified: data.isVerified });
  }, "Takvim kaydı kaydedildi; tüm tarih hesapları güncellendi.");
}

export async function deleteCalendarEventAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("calendar.manage");
    await db.calendarEvent.delete({ where: { id: str(f, "id") } });
    await audit(user.id, "calendar.delete", "CalendarEvent", str(f, "id"));
  }, "Kayıt silindi.");
}

export async function saveCalendarSettingsAction(_: unknown, f: FormData): R {
  return runAction(async () => {
    const user = await requirePermission("calendar.manage");
    const week = f.getAll("workWeek").map(Number).filter((n) => n >= 0 && n <= 6);
    if (!week.length) throw new AppError("En az bir çalışma günü seçiniz.");
    await setSetting("calendar.workWeek", week, user.id);
    await setSetting("calendar.notes", str(f, "notes"), user.id);
    await audit(user.id, "settings.calendar", "SystemSetting", "calendar.workWeek", { week });
  }, "Takvim ayarları kaydedildi.");
}
