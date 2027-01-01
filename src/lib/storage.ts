import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { AppError } from "./errors";

/**
 * Dosya depolama adaptörü. Prototipte yerel disk (public klasörü dışında) kullanılır.
 * Üretimde aynı arayüzle S3 uyumlu nesne depolamaya (MinIO / bulut) geçilebilir.
 */
export interface StorageAdapter {
  put(key: string, data: Buffer): Promise<void>;
  get(key: string): Promise<Buffer>;
  exists(key: string): Promise<boolean>;
}

const ROOT = path.resolve(process.cwd(), process.env.STORAGE_DIR || "./storage");

function safePath(key: string) {
  const p = path.resolve(ROOT, key);
  if (!p.startsWith(ROOT + path.sep)) throw new AppError("Geçersiz dosya yolu.", 400);
  return p;
}

export const localStorage: StorageAdapter = {
  async put(key, data) {
    const p = safePath(key);
    await fs.mkdir(path.dirname(p), { recursive: true });
    await fs.writeFile(p, data);
  },
  async get(key) {
    return fs.readFile(safePath(key));
  },
  async exists(key) {
    try {
      await fs.access(safePath(key));
      return true;
    } catch {
      return false;
    }
  },
};

const postgresFiles: StorageAdapter = {
  async put(key, data) {
    const { db } = await import("./db");
    await db.demoFile.create({ data: { key, data: new Uint8Array(data) } });
  },
  async get(key) {
    const { db } = await import("./db");
    const file = await db.demoFile.findUniqueOrThrow({ where: { key } });
    return Buffer.from(file.data);
  },
  async exists(key) {
    const { db } = await import("./db");
    return !!await db.demoFile.findUnique({ where: { key }, select: { key: true } });
  },
};
const cloud = process.env.DEMO_MODE === "1";
export const storage: StorageAdapter = cloud ? postgresFiles : localStorage;
export const storageRoot = cloud ? "PostgreSQL · staj_demo" : ROOT;

export function newKey(prefix: string, fileName: string) {
  const ext = path.extname(fileName).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 8);
  const d = new Date();
  return `${prefix}/${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, "0")}/${crypto.randomUUID()}${ext}`;
}

export const sha256 = (buf: Buffer) => crypto.createHash("sha256").update(buf).digest("hex");

const MAGIC: Record<string, (b: Buffer) => boolean> = {
  "application/pdf": (b) => b.subarray(0, 5).toString("latin1") === "%PDF-",
  "image/png": (b) => b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": (b) => b[0] === 0x50 && b[1] === 0x4b,
};

const EXT_MIME: Record<string, string> = {
  ".pdf": "application/pdf",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Uzantı + dosya imzası (magic bytes) + boyut kontrolü. İstemcinin bildirdiği MIME türüne güvenilmez. */
export function validateUpload(fileName: string, data: Buffer, accept: string, maxSizeMb: number): string {
  if (data.length === 0) throw new AppError("Dosya boş görünüyor.");
  if (data.length > maxSizeMb * 1024 * 1024) throw new AppError(`Dosya boyutu en fazla ${maxSizeMb} MB olabilir.`);
  const ext = path.extname(fileName).toLowerCase();
  const allowed = accept.split(",").map((s) => s.trim().toLowerCase());
  if (!allowed.includes(ext)) throw new AppError(`Bu alan için izin verilen biçimler: ${accept}`);
  const mime = EXT_MIME[ext];
  if (!mime || !MAGIC[mime]?.(data)) throw new AppError("Dosya içeriği uzantısıyla uyuşmuyor veya dosya bozuk.");
  return mime;
}

export async function fileFromForm(form: FormData, field: string): Promise<{ name: string; data: Buffer } | null> {
  const f = form.get(field);
  if (!f || typeof f === "string" || f.size === 0) return null;
  return { name: f.name, data: Buffer.from(await f.arrayBuffer()) };
}
