import { db } from "./db";

export async function audit(
  actorId: string | null | undefined,
  action: string,
  entityType?: string,
  entityId?: string,
  details?: Record<string, unknown>,
) {
  try {
    await db.auditLog.create({
      data: {
        actorId: actorId ?? null,
        action,
        entityType,
        entityId,
        details: details ? JSON.stringify(details) : null,
      },
    });
  } catch (e) {
    console.error("[audit] kayıt yazılamadı", e);
  }
}
