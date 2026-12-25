import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import type { Person } from "./pdf";

/** Sentetik kimlik numarası üretir (algoritmaya uygun, gerçek kişiye ait değildir). */
export function fakeTc(seed: number): string {
  const base = String(100000000 + ((seed * 7919) % 899999999)).slice(0, 9).split("").map(Number);
  if (base[0] === 0) base[0] = 1;
  const odd = base[0] + base[2] + base[4] + base[6] + base[8];
  const even = base[1] + base[3] + base[5] + base[7];
  const d10 = (((odd * 7 - even) % 10) + 10) % 10;
  const d11 = (base.reduce((a, b) => a + b, 0) + d10) % 10;
  return [...base, d10, d11].join("");
}

export function fakeIban(seed: number): string {
  const bban = ("00062" + "0" + String(1000000000000000 + seed * 104729).slice(0, 16)).padEnd(22, "0").slice(0, 22);
  const numeric = (bban + "TR00").replace(/[A-Z]/g, (c) => String(c.charCodeAt(0) - 55));
  let rem = 0;
  for (const ch of numeric) rem = (rem * 10 + Number(ch)) % 97;
  const check = String(98 - rem).padStart(2, "0");
  return `TR${check}${bban}`;
}

export const keyToTr = (k: string) => k.split("-").reverse().join(".");

/**
 * Öğrencinin yükleyeceği Excel dosyasını, staj bürosunun paylaştığı gerçek şablon
 * (docs/referans/sigorta-excel-sablonu.xlsx) üzerine sentetik veriyle doldurur.
 */
export async function buildStudentExcel(p: Person & { birthDate: string; internshipName: string; isPaid: boolean; taxNumber?: string; taxOffice?: string; bankName?: string; iban?: string; employeeCount?: string }, opts: { wrongTemplate?: boolean } = {}) {
  const wb = new ExcelJS.Workbook();
  if (opts.wrongTemplate) {
    const ws = wb.addWorksheet("Sayfa1");
    ws.addRow(["Adı Soyadı", "Numara", "Firma"]);
    ws.addRow([p.fullName, p.studentNo, p.companyName]);
  } else {
    await wb.xlsx.readFile(path.join(process.cwd(), "docs/referans/sigorta-excel-sablonu.xlsx"));
    const ws = wb.worksheets[0];
    const vals = [
      1, p.fullName, p.tcKimlikNo, p.department.split("/")[0].trim(), p.studentNo, p.phone, p.birthDate, p.saturday, p.startDate, p.endDate, Number(p.workDays), p.email,
      p.internshipName, p.companyName, p.companyAddress, p.employeeCount ?? "25", p.companyPhone,
      p.isPaid ? p.taxNumber ?? "" : "", p.isPaid ? p.taxOffice ?? "" : "", p.isPaid ? p.bankName ?? "" : "", p.isPaid ? p.iban ?? "" : "",
    ];
    vals.forEach((v, i) => (ws.getRow(3).getCell(i + 1).value = v));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export function referenceTemplate(): Buffer {
  return fs.readFileSync(path.join(process.cwd(), "docs/referans/sigorta-excel-sablonu.xlsx"));
}
