import { db } from "./db";

/**
 * Veritabanı tabanlı arka plan iş kuyruğu.
 * Uzun süren işlemler (belge analizi, OCR, defter analizi, toplu e-posta) web isteğini
 * bloke etmeden burada yürütülür. Üretimde aynı arayüz Redis/BullMQ ile değiştirilebilir;
 * birden fazla worker süreci aynı tabloyu güvenle tüketebilir (iyimser kilitleme).
 */
export type JobHandler = (payload: Record<string, unknown>) => Promise<void>;

const handlers = new Map<string, JobHandler>();

export function registerJob(type: string, handler: JobHandler) {
  handlers.set(type, handler);
}

export async function enqueue(type: string, payload: Record<string, unknown>, delayMs = 0) {
  const job = await db.job.create({ data: { type, payload: JSON.stringify(payload), runAt: new Date(Date.now() + delayMs) } });
  kick();
  return job;
}

async function claimNext() {
  const now = new Date();
  const candidate = await db.job.findFirst({
    where: { status: "QUEUED", runAt: { lte: now } },
    orderBy: { runAt: "asc" },
  });
  if (!candidate) return null;
  const res = await db.job.updateMany({
    where: { id: candidate.id, status: "QUEUED" },
    data: { status: "RUNNING", lockedAt: now, attempts: { increment: 1 } },
  });
  return res.count === 1 ? { ...candidate, attempts: candidate.attempts + 1 } : null;
}

export async function processNext(): Promise<boolean> {
  const job = await claimNext();
  if (!job) return false;
  const handler = handlers.get(job.type);
  try {
    if (!handler) throw new Error(`İş türü için işleyici yok: ${job.type}`);
    await handler(JSON.parse(job.payload));
    await db.job.update({ where: { id: job.id }, data: { status: "DONE", finishedAt: new Date(), lastError: null } });
  } catch (e) {
    const msg = (e as Error).message;
    console.error(`[job] ${job.type} başarısız (deneme ${job.attempts}):`, msg);
    const retry = job.attempts < job.maxAttempts;
    await db.job.update({
      where: { id: job.id },
      data: retry
        ? { status: "QUEUED", lastError: msg, runAt: new Date(Date.now() + 2000 * job.attempts) }
        : { status: "FAILED", lastError: msg, finishedAt: new Date() },
    });
  }
  return true;
}

export async function drainQueue(maxJobs = 500) {
  for (let i = 0; i < maxJobs; i++) if (!(await processNext())) break;
}

// ---- Süreç içi worker (geliştirme ortamı)
const g = globalThis as unknown as { __jobLoop?: { running: boolean; kicked: boolean } };

function kick() {
  if (g.__jobLoop) g.__jobLoop.kicked = true;
}

export function startInlineWorker(intervalMs = 1500) {
  if (g.__jobLoop) return;
  g.__jobLoop = { running: false, kicked: false };
  const loop = async () => {
    const state = g.__jobLoop!;
    if (!state.running) {
      state.running = true;
      state.kicked = false;
      try {
        await db.job.updateMany({
          where: { status: "RUNNING", lockedAt: { lt: new Date(Date.now() - 10 * 60_000) } },
          data: { status: "QUEUED" },
        });
        await drainQueue(50);
      } catch (e) {
        console.error("[worker]", e);
      } finally {
        state.running = false;
      }
    }
    setTimeout(loop, state.kicked ? 50 : intervalMs);
  };
  setTimeout(loop, 500);
  console.log("[worker] süreç içi iş kuyruğu başlatıldı");
}
