import nodemailer from "nodemailer";
import { db } from "./db";
import { storage } from "./storage";

export type MailAttachment = { filename: string; content: Buffer };
export type MailInput = { to: string; subject: string; text: string; attachments?: MailAttachment[]; relatedType?: string; relatedId?: string };
export type MailResult = { status: "SENT" | "SIMULATED" | "FAILED"; provider: string; error?: string; logId: string };

/**
 * E-posta adaptörü.
 * - SMTP_HOST tanımlıysa gerçek gönderim yapılır (status = SENT).
 * - Tanımlı değilse e-posta GÖNDERİLMEZ; RFC822 (.eml) olarak storage/outbox altına yazılır
 *   ve kayıtlarda açıkça "SIMULATED" olarak işaretlenir.
 */
export function emailMode(): "smtp" | "simulated" {
  return process.env.SMTP_HOST ? "smtp" : "simulated";
}

export async function sendEmail(input: MailInput, attempt = 1): Promise<MailResult> {
  const from = process.env.SMTP_FROM || "Staj Komisyonu <staj@example.edu.tr>";
  const mode = emailMode();
  let status: MailResult["status"] = "FAILED";
  let error: string | undefined;
  try {
    // Demo modunda "fail@" içeren adresler başarısız gönderim ve yeniden deneme akışını test etmek içindir.
    if (mode === "simulated" && input.to.includes("fail@")) throw new Error("Alıcı sunucusu iletiyi reddetti (demo test senaryosu)");
    if (mode === "smtp") {
      const t = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT || 587),
        auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
      });
      await t.sendMail({ from, to: input.to, subject: input.subject, text: input.text, attachments: input.attachments });
      status = "SENT";
    } else {
      const t = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
      const info = await t.sendMail({ from, to: input.to, subject: input.subject, text: input.text, attachments: input.attachments });
      const key = `outbox/${new Date().toISOString().slice(0, 10)}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.eml`;
      await storage.put(key, info.message as Buffer);
      status = "SIMULATED";
    }
  } catch (e) {
    error = (e as Error).message;
    status = "FAILED";
  }
  const log = await db.emailLog.create({
    data: {
      to: input.to,
      subject: input.subject,
      body: input.text,
      attachments: input.attachments ? JSON.stringify(input.attachments.map((a) => a.filename)) : null,
      status,
      provider: mode === "smtp" ? "smtp" : "simulated-outbox",
      error,
      attempts: attempt,
      relatedType: input.relatedType,
      relatedId: input.relatedId,
      sentAt: status === "FAILED" ? null : new Date(),
    },
  });
  return { status, provider: log.provider, error, logId: log.id };
}
