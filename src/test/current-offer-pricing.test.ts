import { describe, expect, it } from "vitest";
import { EPIC_SHIFT_APPRAISAL } from "@/config/epicShiftAppraisal";

describe("Organizational Appraisal pricing", () => {
  // PPS-DEC-0082: two tiers replace the single $24,000 price.
  it("shows the Introductory ($11,000) and Full ($29,000) tiers", () => {
    expect(EPIC_SHIFT_APPRAISAL.tiers.introductory.priceUsd).toBe(11000);
    expect(EPIC_SHIFT_APPRAISAL.tiers.full.priceUsd).toBe(29000);
    expect(EPIC_SHIFT_APPRAISAL.tierPriceDisplay).toBe("Introductory $11,000 · Full $29,000");
    expect(EPIC_SHIFT_APPRAISAL.priceDisplay).toBe("From $11,000");
    expect(JSON.stringify(EPIC_SHIFT_APPRAISAL)).not.toContain("24000");
  });
});