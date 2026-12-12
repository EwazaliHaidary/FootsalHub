import { describe, expect, it } from "vitest";
import { afghanMonths, gregorianFromSolar, solarLabel, solarParts } from "./solarDate";

describe("Afghan Solar Hijri dates", () => {
  it("uses Afghan month names and converts both directions", () => {
    expect(afghanMonths[8]).toBe("قوس");
    expect(solarParts("2026-11-29")).toEqual({ year: 1405, month: 9, day: 8 });
    expect(solarLabel("2026-11-29")).toBe("8 قوس 1405");
    expect(gregorianFromSolar(1405, 9, 8)).toBe("2026-11-29");
  });
});
