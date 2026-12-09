import { describe, expect, it } from "vitest";
import { EPIC_SHIFT_APPRAISAL } from "@/config/epicShiftAppraisal";

describe("approved Envision monthly starting price", () => {
  it("uses $5,900 for the offer amount", () => {
    expect(EPIC_SHIFT_APPRAISAL.priceUsd).toBe(5900);
  });
});