import ExcelJS from "exceljs";
import { normalizeTr } from "../validators";

export type ParsedExcel = {
  headers: string[]; // normalize edilmiş başlıklar
  rawHeaders: string[];
  rows: Record<string, string>[]; // normalize başlık → değer
};

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("text" in v) return String((v as { text: unknown }).text);
    if ("result" in v) return cellText((v as { result: ExcelJS.CellValue }).result);
    return "";
  }
  return String(v);
}

export const normHeader = (s: string) => normalizeTr(s).replace(/\s+/g, " ").trim();

/** İlk sayfada "Adı Soyadı" içeren başlık satırını bulur ve altındaki dolu satırları okur. */
export async function readExcel(buffer: Buffer): Promise<ParsedExcel> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer as unknown as ArrayBuffer);
  const ws = wb.worksheets[0];
  if (!ws) throw new Error("Çalışma sayfası bulunamadı");
  let headerRow = -1;
  for (let r = 1; r <= Math.min(15, ws.rowCount); r++) {
    const row = ws.getRow(r);
    let found = false;
    row.eachCell((c) => {
      if (normHeader(cellText(c.value)).includes("adi soyadi")) found = true;
    });
    if (found) {
      headerRow = r;
      break;
    }
  }
  if (headerRow < 0) return { headers: [], rawHeaders: [], rows: [] };
  const colHeaders: Record<number, string> = {};
  const rawHeaders: string[] = [];
  ws.getRow(headerRow).eachCell((c, col) => {
    const t = cellText(c.value);
    if (t.trim()) {
      colHeaders[col] = normHeader(t);
      rawHeaders.push(t.replace(/\s+/g, " ").trim());
    }
  });
  const rows: Record<string, string>[] = [];
  for (let r = headerRow + 1; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const rec: Record<string, string> = {};
    let any = false;
    for (const [col, h] of Object.entries(colHeaders)) {
      const t = cellText(row.getCell(Number(col)).value).trim();
      if (t && !h.startsWith("sira")) any = true;
      rec[h] = t;
    }
    if (any) rows.push(rec);
  }
  return { headers: Object.values(colHeaders), rawHeaders, rows };
}

export function excelValue(row: Record<string, string>, header: string): string | undefined {
  const n = normHeader(header);
  const key = Object.keys(row).find((k) => k.includes(n));
  return key === undefined ? undefined : row[key];
}
