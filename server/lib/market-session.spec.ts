import { describe, expect, it } from "vitest";
import { getIndianMarketStatus } from "./market-session";

describe("getIndianMarketStatus (Asia/Kolkata)", () => {
  it("detects continuous market open during NSE trading hours (IST)", () => {
    // Monday 2026-06-15 10:30:00 IST = 05:00:00 UTC
    const date = new Date("2026-06-15T05:00:00.000Z");
    const status = getIndianMarketStatus(date, "UNAVAILABLE");
    expect(status.timezone).toBe("Asia/Kolkata");
    expect(status.session).toBe("OPEN");
    expect(status.isOpen).toBe(true);
    expect(status.istDate).toBe("2026-06-15");
  });

  it("detects pre-open session between 09:00 and 09:08 IST", () => {
    // Monday 2026-06-15 09:04:00 IST = 03:34:00 UTC
    const date = new Date("2026-06-15T03:34:00.000Z");
    const status = getIndianMarketStatus(date);
    expect(status.session).toBe("PRE_OPEN");
    expect(status.isOpen).toBe(false);
  });

  it("detects weekend closure on Saturday/Sunday IST", () => {
    // Sunday 2026-06-14 11:00:00 IST = 05:30:00 UTC
    const date = new Date("2026-06-14T05:30:00.000Z");
    const status = getIndianMarketStatus(date);
    expect(status.session).toBe("CLOSED_WEEKEND");
    expect(status.isOpen).toBe(false);
  });

  it("detects NSE exchange holiday (Gandhi Jayanti)", () => {
    // Friday 2026-10-02 11:00:00 IST = 05:30:00 UTC
    const date = new Date("2026-10-02T05:30:00.000Z");
    const status = getIndianMarketStatus(date);
    expect(status.session).toBe("CLOSED_HOLIDAY");
    expect(status.holidayName).toBe("Mahatma Gandhi Jayanti");
    expect(status.isOpen).toBe(false);
  });
});
