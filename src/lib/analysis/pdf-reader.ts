import { getDocumentProxy, extractTextItems, extractImages } from "unpdf";
import type { Region } from "./templates";

export type PageImage = { data: Uint8Array; width: number; height: number; bounds: { x: number; y: number; width: number; height: number } };

export type ParsedPage = {
  pageNo: number;
  width: number;
  height: number;
  lines: string[];
  text: string;
  images: PageImage[];
  ocr?: { text: string; confidence: number } | null;
};

export type ParsedPdf = { pageCount: number; pages: ParsedPage[] };

/** PDF'i sayfa sayfa okur: sayfa ölçüleri, satırlara gruplanmış metin ve gömülü görüntülerin pikselleri. */
export async function readPdf(buffer: Buffer | Uint8Array, opts: { images?: boolean } = {}): Promise<ParsedPdf> {
  const pdf = await getDocumentProxy(new Uint8Array(buffer), {
    isOffscreenCanvasSupported: false,
    isImageDecoderSupported: false,
  } as never);
  try {
    const { items } = await extractTextItems(pdf);
    const pages: ParsedPage[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const [, , w, h] = page.view;
      const lines = groupLines(items[i - 1] ?? []);
      const images = opts.images === false ? [] : ((await extractImages(pdf, i)) as PageImage[]);
      pages.push({ pageNo: i, width: w, height: h, lines, text: lines.join("\n"), images });
    }
    return { pageCount: pdf.numPages, pages };
  } finally {
    await (pdf as unknown as { cleanup?: () => Promise<void> }).cleanup?.();
  }
}

function groupLines(items: { str: string; x: number; y: number }[]): string[] {
  const rows: { y: number; parts: { x: number; s: string }[] }[] = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    let row = rows.find((r) => Math.abs(r.y - it.y) < 3);
    if (!row) {
      row = { y: it.y, parts: [] };
      rows.push(row);
    }
    row.parts.push({ x: it.x, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) =>
    r.parts
      .sort((a, b) => a.x - b.x)
      .map((p) => p.s)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

/** Satır listesinden "Etiket: değer" biçimindeki alan değerini bulur. */
export function fieldValue(lines: string[], label: string): string | null {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(`^${esc}\\s*:\\s*(.*)$`, "i");
  for (const l of lines) {
    const m = l.match(re);
    if (m) return m[1].trim();
  }
  return null;
}

export type InkStats = { pixels: number; dark: number; faint: number; darkRatio: number; faintRatio: number; covered: boolean };

/**
 * Bir sayfa bölgesindeki "mürekkep" yoğunluğunu ölçer. Bölgeyle kesişen tüm görüntüler
 * (küçük imza görselleri veya tam sayfa taramalar) piksel düzeyinde incelenir.
 * dark  : belirgin mürekkep (luminans < 150)
 * faint : silik iz (150 ≤ luminans < 238)
 */
export function regionInk(page: ParsedPage, r: Region): InkStats {
  let pixels = 0;
  let dark = 0;
  let faint = 0;
  let covered = false;
  for (const img of page.images) {
    const b = img.bounds;
    const ix0 = Math.max(r.x, b.x);
    const iy0 = Math.max(r.y, b.y);
    const ix1 = Math.min(r.x + r.w, b.x + b.width);
    const iy1 = Math.min(r.y + r.h, b.y + b.height);
    if (ix1 <= ix0 || iy1 <= iy0) continue;
    covered = true;
    const px0 = Math.floor(((ix0 - b.x) / b.width) * img.width);
    const px1 = Math.ceil(((ix1 - b.x) / b.width) * img.width);
    const py0 = Math.floor(((b.y + b.height - iy1) / b.height) * img.height);
    const py1 = Math.ceil(((b.y + b.height - iy0) / b.height) * img.height);
    const step = Math.max(1, Math.floor(Math.sqrt(((px1 - px0) * (py1 - py0)) / 60000)));
    for (let y = py0; y < py1; y += step)
      for (let x = px0; x < px1; x += step) {
        const i = (y * img.width + x) * 4;
        const a = img.data[i + 3] / 255;
        const lum = (0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2]) * a + 255 * (1 - a);
        pixels++;
        if (lum < 150) dark++;
        else if (lum < 238) faint++;
      }
  }
  // Bölge alanına göre normalize et (görüntü bölgenin yalnızca bir kısmını kaplıyor olabilir)
  return { pixels, dark, faint, darkRatio: pixels ? dark / pixels : 0, faintRatio: pixels ? faint / pixels : 0, covered };
}

/** Tam sayfa tarama kalitesi: luminans standart sapması (kontrast) ve kenar yoğunluğu. */
export function scanQuality(page: ParsedPage): { isImageOnly: boolean; contrast: number; edgeDensity: number } | null {
  const big = page.images.find((im) => im.bounds.width * im.bounds.height > page.width * page.height * 0.6);
  if (!big) return null;
  const { data, width, height } = big;
  const step = Math.max(1, Math.floor(Math.sqrt((width * height) / 120000)));
  let n = 0;
  let sum = 0;
  let sum2 = 0;
  let edges = 0;
  for (let y = step; y < height; y += step)
    for (let x = step; x < width; x += step) {
      const i = (y * width + x) * 4;
      const l = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const j = (y * width + x - step) * 4;
      const l2 = 0.299 * data[j] + 0.587 * data[j + 1] + 0.114 * data[j + 2];
      n++;
      sum += l;
      sum2 += l * l;
      if (Math.abs(l - l2) > 60) edges++;
    }
  const mean = sum / n;
  return { isImageOnly: page.lines.length === 0, contrast: Math.sqrt(sum2 / n - mean * mean), edgeDensity: edges / n };
}
