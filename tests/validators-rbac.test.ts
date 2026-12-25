import { describe, expect, it } from "vitest";
import { findDates, formatPhone, isValidEmail, isValidIban, isValidPhone, isValidTcKimlik, normalizeTr } from "../src/lib/validators";
import { fakeIban, fakeTc } from "../src/lib/fixtures/scenario";
import { PERMISSIONS, can, homePathFor } from "../src/lib/rbac";

describe("biçimsel doğrulayıcılar", () => {
  it("T.C. kimlik numarası algoritması", () => {
    for (let i = 0; i < 20; i++) expect(isValidTcKimlik(fakeTc(1000 + i))).toBe(true);
    expect(isValidTcKimlik("12345678901")).toBe(false);
    expect(isValidTcKimlik("01234567890")).toBe(false);
    expect(isValidTcKimlik("123")).toBe(false);
  });

  it("IBAN mod-97 kontrolü", () => {
    for (let i = 1; i < 10; i++) expect(isValidIban(fakeIban(i))).toBe(true);
    const bad = fakeIban(3).slice(0, -1) + ((Number(fakeIban(3).slice(-1)) + 1) % 10);
    expect(isValidIban(bad)).toBe(false);
    expect(isValidIban("DE89370400440532013000")).toBe(false);
  });

  it("telefon numarası", () => {
    expect(isValidPhone("0532 123 45 67")).toBe(true);
    expect(isValidPhone("+90 532 123 45 67")).toBe(true);
    expect(isValidPhone("5321234567")).toBe(true);
    expect(isValidPhone("0532 123 45")).toBe(false);
    expect(isValidPhone("0832 123 45 67")).toBe(false);
    expect(formatPhone("+905321234567")).toBe("0532 123 45 67");
  });

  it("e-posta, Türkçe normalize ve tarih bulma", () => {
    expect(isValidEmail("a.b@ogr.demo.edu.tr")).toBe(true);
    expect(isValidEmail("a@b")).toBe(false);
    expect(normalizeTr("İŞLETME Çalışma Günü")).toBe("isletme calisma gunu");
    expect(findDates("06.07.2027 - 31/02/2027 ve 1-8-2027")).toEqual(["2027-07-06", "2027-08-01"]);
  });
});

describe("yetki tablosu (backend RBAC)", () => {
  it("öğrenci başkalarının verisine ve yönetim işlemlerine erişemez", () => {
    expect(can("STUDENT", "application.own")).toBe(true);
    for (const p of ["application.viewAll", "application.review", "sicil.view", "sicil.manage", "insurance.export", "users.manage", "logs.view", "chat.review"] as const) {
      expect(can("STUDENT", p)).toBe(false);
    }
  });

  it("sicil fişini yalnızca komisyon yükler; danışman göremez", () => {
    expect(can("COMMISSION", "sicil.manage")).toBe(true);
    expect(can("ADMIN", "sicil.manage")).toBe(false);
    expect(can("ADVISOR", "sicil.view")).toBe(false);
  });

  it("nihai kararlar yalnızca komisyondadır", () => {
    expect(PERMISSIONS["application.review"]).toEqual(["COMMISSION"]);
    expect(PERMISSIONS["diary.review"]).toEqual(["COMMISSION"]);
    expect(can("ADMIN", "application.review")).toBe(false);
  });

  it("bilinmeyen rol hiçbir yetki almaz", () => {
    expect(can(undefined, "application.own")).toBe(false);
    expect(can("HACKER", "users.manage")).toBe(false);
    expect(homePathFor("HACKER")).toBe("/giris");
  });
});
