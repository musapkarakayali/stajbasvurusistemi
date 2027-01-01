import ExcelJS from "exceljs";
import type { ExportColumn } from "../settings";

export type Row = Record<string, string | number | null | undefined>;

export async function buildXlsx(sheetName: string, columns: ExportColumn[], rows: Row[], note?: string): Promise<Buffer> {
  const cols = columns.filter((c) => c.enabled);
  const wb = new ExcelJS.Workbook();
  wb.creator = "Akıllı Staj Yönetim Sistemi";
  wb.created = new Date();
  const ws = wb.addWorksheet(sheetName.slice(0, 30));
  let headerRowNo = 1;
  if (note) {
    ws.addRow([note]);
    ws.mergeCells(1, 1, 1, Math.max(1, cols.length));
    ws.getRow(1).font = { italic: true, color: { argb: "FF6B7280" } };
    headerRowNo = 2;
  }
  ws.addRow(cols.map((c) => c.header));
  const hr = ws.getRow(headerRowNo);
  hr.font = { bold: true, color: { argb: "FFFFFFFF" } };
  hr.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  hr.height = 36;
  hr.eachCell((cell) => {
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E3A8A" } };
    cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
  });
  for (const r of rows) {
    const row = ws.addRow(cols.map((c) => r[c.key] ?? ""));
    row.eachCell((cell) => (cell.border = { top: { style: "thin", color: { argb: "FFD1D5DB" } }, bottom: { style: "thin", color: { argb: "FFD1D5DB" } }, left: { style: "thin", color: { argb: "FFD1D5DB" } }, right: { style: "thin", color: { argb: "FFD1D5DB" } } }));
  }
  cols.forEach((c, i) => {
    const maxLen = Math.max(c.header.length, ...rows.map((r) => String(r[c.key] ?? "").length));
    ws.getColumn(i + 1).width = Math.min(48, Math.max(10, maxLen + 2));
  });
  ws.views = [{ state: "frozen", ySplit: headerRowNo }];
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function buildCsv(columns: ExportColumn[], rows: Row[]): Buffer {
  const cols = columns.filter((c) => c.enabled);
  const esc = (v: unknown) => {
    const s = String(v ?? "");
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [cols.map((c) => esc(c.header)).join(";"), ...rows.map((r) => cols.map((c) => esc(r[c.key])).join(";"))];
  // BOM: Excel'in Türkçe karakterleri doğru açması için
  return Buffer.from("\uFEFF" + lines.join("\r\n"), "utf8");
}

/** Excel hücrelerini düz metin olarak döndürür. Formül ve bağlantılar çalıştırılmaz. */
export async function previewSheets(data: Buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as unknown as ArrayBuffer);
  return wb.worksheets.filter(s => s.state === "visible" || !s.state).slice(0, 6).map(sheet => {
    let truncated = sheet.columnCount > 40 || sheet.actualRowCount > 100 || wb.worksheets.length > 6;
    const width = Math.min(sheet.columnCount, 40);
    const rows:string[][] = [];
    sheet.eachRow(row => {
      if (rows.length >= 100) return;
      rows.push(Array.from({length:width}, (_,i) => {
        const cell = row.getCell(i+1);
        const value = cell.value;
        const text = value instanceof Date ? value.toLocaleDateString("tr-TR",{timeZone:"UTC"}) :
          cell.type === ExcelJS.ValueType.Formula ? "=" + cell.formula : cell.text;
        if (text.length > 512) truncated = true;
        return text.slice(0,512);
      }));
    });
    return { name:sheet.name,rows,truncated };
  });
}
