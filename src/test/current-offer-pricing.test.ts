import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { EPIC_SHIFT_APPRAISAL } from "@/config/epicShiftAppraisal";

const page = readFileSync(join(process.cwd(), "src/pages/pps/v3/EnvisionShift.tsx"), "utf-8");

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

describe("Organizational Appraisal tier cards", () => {
  // PPS Admin, 2026-12-11: split the single Investment box and the combined "What to expect"
  // list into one card per tier, with "What's included" unchanged on the far right.
  it("gives the Introductory and Full tiers their own cards", () => {
    expect(page).toContain("appraisalTiers.map");
    expect(page).toContain("EPIC_SHIFT_APPRAISAL.tiers.introductory.priceDisplay");
    expect(page).toContain("EPIC_SHIFT_APPRAISAL.tiers.full.priceDisplay");
    expect(page).toContain("Six interviews on a defined question");
    expect(page).toContain("8–12 cross-functional interviews");
  });

  it("drops the single Investment box and the combined What to expect list", () => {
    expect(page).not.toContain(">Investment<");
    expect(page).not.toContain(">What to expect<");
    expect(page).not.toContain("EPIC_SHIFT_APPRAISAL.tierPriceDisplay");
  });

  it("keeps the What's included card and states the shared outcome once", () => {
    expect(page).toContain(">What's included<");
    expect(page).toContain("an organizational 360 and strategic appraisal");
    expect(page).toContain("your P.A.T.H. Roadmap and recommended next step");
  });

  // PPS Admin, 2026-12-11: a CTA button under the cards, above "What Clarity Is Worth".
  it("puts a call to action under the tier cards, above the calculator", () => {
    const cards = page.indexOf("appraisalTiers.map");
    const cta = page.indexOf("Get clarity with an Organizational Appraisal");
    const calculator = page.indexOf("What Clarity Is Worth");
    expect(cards).toBeGreaterThan(-1);
    expect(cta).toBeGreaterThan(cards);
    expect(cta).toBeLessThan(calculator);
    expect(page.slice(cta - 400, cta)).toContain("APPRAISAL_INQUIRY_HREF");
  });
});