export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = "AppError";
  }
}

export type ActionResult<T = undefined> = { ok: true; message?: string; data?: T } | { ok: false; error: string };

/** Sunucu aksiyonlarını sarmalar: beklenen hataları kullanıcı mesajına çevirir, beklenmeyenleri loglar. */
export async function runAction<T>(fn: () => Promise<T | ActionResult<T>>, okMessage?: string): Promise<ActionResult<T>> {
  try {
    const res = await fn();
    if (res && typeof res === "object" && "ok" in (res as object)) return res as ActionResult<T>;
    return { ok: true, message: okMessage, data: res as T };
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT")) throw e;
    if (e instanceof AppError) return { ok: false, error: e.message };
    console.error("[action-error]", e);
    return { ok: false, error: "Beklenmeyen bir hata oluştu. İşlem kaydedildi; lütfen tekrar deneyiniz." };
  }
}
