import path from "node:path";
import { PNG } from "pngjs";
import type { ParsedPage } from "./pdf-reader";

/**
 * OCR adaptörü. Varsayılan sağlayıcı Tesseract'tır (yerelde çalışır, veri sunucu dışına çıkmaz).
 * Türkçe dil verisi npm paketinden (@tesseract.js-data/tur) okunur; internet gerekmez.
 */
export interface OcrProvider {
  name: string;
  recognize(png: Buffer): Promise<{ text: string; confidence: number }>;
}

type TessWorker = { recognize(img: Buffer): Promise<{ data: { text: string; confidence: number } }>; terminate(): Promise<unknown> };

let workerPromise: Promise<TessWorker> | null = null;

async function getTesseract(): Promise<TessWorker> {
  if (!workerPromise) {
    workerPromise = (async () => {
      const { createWorker } = await import("tesseract.js");
      const langPath = path.join(process.cwd(), "node_modules/@tesseract.js-data/tur/4.0.0");
      return (await createWorker("tur", 1, {
        langPath,
        gzip: true,
        cachePath: path.join(process.cwd(), process.env.STORAGE_DIR || "./storage", ".ocr-cache"),
      })) as unknown as TessWorker;
    })();
    workerPromise.catch(() => (workerPromise = null));
  }
  return workerPromise;
}

const tesseractProvider: OcrProvider = {
  name: "tesseract",
  async recognize(png) {
    const w = await getTesseract();
    const res = await Promise.race([
      w.recognize(png),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error("OCR zaman aşımı")), 60_000)),
    ]);
    return { text: res.data.text ?? "", confidence: res.data.confidence ?? 0 };
  },
};

export function getOcrProvider(): OcrProvider | null {
  return (process.env.OCR_PROVIDER ?? "tesseract") === "tesseract" ? tesseractProvider : null;
}

/** Metin katmanı olmayan sayfalarda en büyük görüntüyü OCR'a gönderir. */
export async function ocrPage(page: ParsedPage): Promise<{ text: string; confidence: number; provider: string } | null> {
  const provider = getOcrProvider();
  if (!provider) return null;
  const img = [...page.images].sort((a, b) => b.width * b.height - a.width * a.height)[0];
  if (!img) return null;
  const png = new PNG({ width: img.width, height: img.height });
  png.data = Buffer.from(img.data.buffer, img.data.byteOffset, img.data.byteLength);
  try {
    const r = await provider.recognize(PNG.sync.write(png));
    return { ...r, provider: provider.name };
  } catch (e) {
    console.warn("[ocr] başarısız:", (e as Error).message);
    return null;
  }
}
