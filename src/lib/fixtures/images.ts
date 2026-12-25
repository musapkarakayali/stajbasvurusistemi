import { PNG } from "pngjs";

/** Sentetik imza, kaşe ve tarama görüntüleri üretir (yalnızca test verisi için). */

type RGB = [number, number, number];

function blank(w: number, h: number, alpha = 0): PNG {
  const png = new PNG({ width: w, height: h });
  for (let i = 0; i < w * h; i++) {
    png.data[i * 4] = 255;
    png.data[i * 4 + 1] = 255;
    png.data[i * 4 + 2] = 255;
    png.data[i * 4 + 3] = alpha;
  }
  return png;
}

function dot(png: PNG, x: number, y: number, r: number, c: RGB, a = 255) {
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const px = Math.round(x + dx);
      const py = Math.round(y + dy);
      if (px < 0 || py < 0 || px >= png.width || py >= png.height) continue;
      const i = (py * png.width + px) * 4;
      png.data[i] = c[0];
      png.data[i + 1] = c[1];
      png.data[i + 2] = c[2];
      png.data[i + 3] = a;
    }
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function signaturePng(opts: { faint?: boolean; seed?: number } = {}): Buffer {
  const w = 420;
  const h = 160;
  const png = blank(w, h);
  const r = rng(opts.seed ?? 7);
  const color: RGB = opts.faint ? [222, 226, 240] : [20, 30, 110];
  const a1 = 20 + r() * 15;
  const f1 = 0.03 + r() * 0.02;
  const f2 = 0.11 + r() * 0.05;
  for (let t = 0; t < 1; t += 0.0008) {
    const x = 30 + t * 360;
    const y = 80 + Math.sin(x * f1) * a1 + Math.sin(x * f2) * 12 * Math.cos(t * 9);
    dot(png, x, y, opts.faint ? 1 : 2, color);
  }
  for (let t = 0; t < Math.PI * 2; t += 0.01) dot(png, 90 + Math.cos(t) * 28, 70 + Math.sin(t) * 40, opts.faint ? 1 : 2, color);
  return PNG.sync.write(png);
}

export function stampPng(opts: { faint?: boolean; seed?: number } = {}): Buffer {
  const s = 300;
  const png = blank(s, s);
  const r = rng(opts.seed ?? 3);
  const color: RGB = opts.faint ? [196, 204, 232] : [30, 55, 165];
  const cx = s / 2;
  const cy = s / 2;
  const ring = (rad: number, thick: number) => {
    for (let t = 0; t < Math.PI * 2; t += 0.004) {
      if (opts.faint && r() < 0.45) continue;
      dot(png, cx + Math.cos(t) * rad, cy + Math.sin(t) * rad, thick, color);
    }
  };
  ring(135, 4);
  ring(100, 2);
  // "yazı" izlenimi veren kısa çizgiler
  for (let i = 0; i < 46; i++) {
    const ang = (i / 46) * Math.PI * 2;
    for (let k = 0; k < 18; k++) {
      if (opts.faint && r() < 0.5) continue;
      dot(png, cx + Math.cos(ang) * (106 + k), cy + Math.sin(ang) * (106 + k), 1, color);
    }
  }
  for (let row = 0; row < 3; row++)
    for (let x = cx - 70; x < cx + 70; x += 1) {
      if ((x | 0) % 9 < 6 && !(opts.faint && r() < 0.5)) dot(png, x, cy - 25 + row * 25, 2, color);
    }
  return PNG.sync.write(png);
}

/** Okunamayan tarama: düşük kontrastlı gürültü + bulanık lekeler. */
export function unreadableScanPng(seed = 11): Buffer {
  const w = 620;
  const h = 877;
  const png = blank(w, h, 255);
  const r = rng(seed);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const base = 172 + Math.sin(x / 37) * 8 + Math.cos(y / 53) * 8;
      const v = Math.max(0, Math.min(255, base + (r() - 0.5) * 70));
      png.data[i] = v;
      png.data[i + 1] = v - 4;
      png.data[i + 2] = v - 10;
    }
  return PNG.sync.write(png);
}
