import { describe, expect, it } from "vitest";
import { dateTime, holdLabel, money, pct, signedMoney, signedPct } from "./format";

describe("format", () => {
  it("formats money with sign and grouping", () => {
    expect(money(1234.5)).toBe("$1,234.50");
    expect(money(-5)).toBe("-$5.00");
    expect(signedMoney(0)).toBe("$0.00");
    expect(signedMoney(12, 0)).toBe("+$12");
    expect(signedMoney(-12, 0)).toBe("-$12");
  });
  it("formats percentages", () => {
    expect(pct(61.234)).toBe("61.2%");
    expect(signedPct(-1.5)).toBe("-1.50%");
  });
  it("shortens ISO times without converting time zone", () => {
    expect(dateTime("2026-03-04T09:15:00+00:00")).toBe("2026-03-04 09:15");
  });
  it("labels hold time", () => {
    expect(holdLabel(45)).toBe("45m");
    expect(holdLabel(135)).toBe("2h 15m");
  });
});
