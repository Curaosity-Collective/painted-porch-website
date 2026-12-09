import { describe, expect, it } from "vitest";
import { EPIC_SHIFT_APPRAISAL } from "@/config/epicShiftAppraisal";

describe("Organizational Appraisal pricing", () => {
  it("retains the $24,000 appraisal amount", () => {
    expect(EPIC_SHIFT_APPRAISAL.priceUsd).toBe(24000);
  });
});