import { describe, expect, it } from "vitest";
import { addWorkDays, buildContext, countWorkDays, isWorkDay, validateInternshipDates } from "../src/lib/calendar/engine";
import { answerCalendarQuestion } from "../src/lib/chat/calendar-intent";

const events = [
  { type: "HOLIDAY", title: "Demokrasi ve Millî Birlik Günü", startDate: "2027-07-15", endDate: "2027-07-15", isVerified: true },
  { type: "HALF_HOLIDAY", title: "Arife", startDate: "2027-07-20", endDate: "2027-07-20", isVerified: true },
  { type: "EXAM", title: "Bütünleme sınavları", startDate: "2027-07-01", endDate: "2027-07-07", isVerified: true },
  { type: "INTERNSHIP_WINDOW", title: "Yaz stajı", startDate: "2027-06-28", endDate: "2027-09-17", isVerified: true },
];
const ctx = buildContext(events);

describe("takvim motoru (deterministik)", () => {
  it("hafta sonu ve resmî tatili iş günü saymaz", () => {
    expect(isWorkDay("2027-07-10", ctx).work).toBe(false); // Cumartesi
    expect(isWorkDay("2027-07-15", ctx)).toEqual({ work: false, reason: "Demokrasi ve Millî Birlik Günü" });
    expect(isWorkDay("2027-07-16", ctx).work).toBe(true);
  });

  it("cumartesi dahil seçeneği uygulanır", () => {
    expect(isWorkDay("2027-07-10", ctx, true).work).toBe(true);
    expect(isWorkDay("2027-07-11", ctx, true).work).toBe(false);
  });

  it("aralıktaki iş günlerini ve atlanan tatilleri sayar", () => {
    const r = countWorkDays("2027-07-12", "2027-07-23", ctx);
    expect(r.workDays).toBe(9);
    expect(r.calendarDays).toBe(12);
    expect(r.skippedHolidays.map((h) => h.date)).toEqual(["2027-07-15"]);
    expect(r.halfDays.map((h) => h.date)).toEqual(["2027-07-20"]);
  });

  it("N iş günü sonrası bitiş tarihini tatili atlayarak bulur", () => {
    expect(addWorkDays("2027-07-12", 5, ctx)).toBe("2027-07-19");
    expect(addWorkDays("2027-07-12", 0, ctx)).toBeNull();
  });

  it("staj tarihlerini doğrular", () => {
    const short = validateInternshipDates({ start: "2027-07-12", end: "2027-07-16", requiredWorkDays: 20, today: "2027-01-01" }, ctx);
    expect(short.issues.find((i) => i.code === "TOO_SHORT")?.level).toBe("error");
    expect(short.workDays).toBe(4);

    const order = validateInternshipDates({ start: "2027-07-20", end: "2027-07-12", requiredWorkDays: 20 }, ctx);
    expect(order.issues[0].code).toBe("DATE_ORDER");

    const weekend = validateInternshipDates({ start: "2027-07-10", end: "2027-08-10", requiredWorkDays: 20, today: "2027-01-01" }, ctx);
    expect(weekend.issues.some((i) => i.code === "START_NON_WORKDAY")).toBe(true);

    const exam = validateInternshipDates({ start: "2027-07-05", end: "2027-08-02", requiredWorkDays: 20, today: "2027-01-01" }, ctx);
    expect(exam.issues.some((i) => i.code === "EXAM_OVERLAP")).toBe(true);

    const none = validateInternshipDates({ start: "2027-07-12", end: "2027-08-09", requiredWorkDays: null, today: "2027-01-01" }, ctx);
    expect(none.issues.some((i) => i.code === "NO_DURATION_RULE")).toBe(true);
  });

  it("chatbot tarih sorularını motorla yanıtlar", () => {
    const a = answerCalendarQuestion("12.07.2027 ile 23.07.2027 arası kaç iş günü?", ctx, events, "2027-01-01");
    expect(a).toContain("9 iş günü");
    const b = answerCalendarQuestion("15.07.2027 tarihinde staj yapabilir miyim?", ctx, events, "2027-01-01");
    expect(b).toContain("iş günü değildir");
    expect(answerCalendarQuestion("Staj defterini kim yükler?", ctx, events)).toBeNull();
  });
});
