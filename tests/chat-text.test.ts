import { describe, expect, it } from "vitest";
import { bm25, isDomainQuestion, terms } from "../src/lib/chat/text";

describe("chatbot metin işleme", () => {
  it("Türkçe çekimleri aynı köke bağlar", () => {
    expect(terms("sicil fişini")).toEqual(expect.arrayContaining(["sicil", "fisin", "fisi"]));
    expect(terms("Sicil fişi")).toEqual(expect.arrayContaining(["sicil", "fisi"]));
  });

  it("staj kapsamı dışındaki soruları ayırt eder", () => {
    expect(isDomainQuestion("Staj defterini kim yükler?")).toBe(true);
    expect(isDomainQuestion("Ek-2 formu ücretsiz stajda gerekli mi?")).toBe(true);
    expect(isDomainQuestion("Yemekhane menüsü nedir?")).toBe(false);
    expect(isDomainQuestion("E-posta hesabımı nasıl değiştirebilirim?")).toBe(false);
  });

  it("BM25 ilgili belgeyi öne alır ve kaynakta olmayan terimde kapsamayı düşürür", () => {
    const docs = [
      { id: "defter", terms: terms("Staj defteri öğrenci tarafından sisteme yüklenir. Defter sayfaları komisyonca incelenir.") },
      { id: "sicil", terms: terms("Sicil fişi firma tarafından kapalı ve mühürlü zarfla elden teslim edilir; komisyon tarar.") },
      { id: "sigorta", terms: terms("Sigorta girişi staj bürosu tarafından yapılır; öğrenci e-Devlet üzerinden kontrol eder.") },
    ];
    const r = bm25(terms("Staj defterini kim yükler?"), docs);
    expect(r[0].id).toBe("defter");
    expect(r[0].coverage).toBeGreaterThan(0.6);

    const foreign = bm25(terms("Yurt dışındaki firmada staj yapabilir miyim?"), docs);
    expect(foreign[0]?.coverage ?? 0).toBeLessThan(0.5);
  });
});
