import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  findSubmittedOpportunity,
  isCalendarDate,
  submissionMarker,
} from "../../supabase/functions/_shared/contact-submission";

/**
 * The four contact-form defects PPS Admin approved fixing on 2026-12-09
 * ("Fix the four defects now? Yes"): retried submissions, the 6+ months timeframe,
 * the dropped Find Your Next ShIFt tag, and a specific date with no date.
 */

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf-8");
const HANDLER = read("supabase/functions/submit-ghl-lead/index.ts");
const FORM = read("src/pages/pps/PPSContact.tsx");

describe("1. A retried submission doesn't open a second opportunity", () => {
  const id = "4b2f7a8e-8f1c-4d7e-9a51-2f0c3d6e9b10";

  it("finds the opportunity a submission already made, in any of GHL's field shapes", () => {
    const marker = `Hello\n\n${submissionMarker(id)}`;
    expect(findSubmittedOpportunity([{ id: "a", customFields: [{ fieldValueString: "other" }] }, { id: "b", customFields: [{ fieldValueString: marker }] }], id)).toBe("b");
    expect(findSubmittedOpportunity([{ id: "c", customFields: [{ field_value: marker }] }], id)).toBe("c");
    expect(findSubmittedOpportunity([{ id: "d", customFields: [{ fieldValue: marker }] }], id)).toBe("d");
  });

  it("finds nothing for a new submission or an empty search", () => {
    expect(findSubmittedOpportunity([{ id: "a", customFields: [{ fieldValueString: submissionMarker("other-id") }] }], id)).toBeUndefined();
    expect(findSubmittedOpportunity(undefined, id)).toBeUndefined();
  });

  it("the handler searches before it creates, and stamps the ID on new opportunities", () => {
    expect(HANDLER).toMatch(/findExistingOpportunityForSubmission\(apiKey, locationId, contactId, pipelineId, submissionId\)/);
    expect(HANDLER.indexOf("findExistingOpportunityForSubmission(apiKey")).toBeLessThan(HANDLER.indexOf("await createOpportunity("));
    expect(HANDLER).toMatch(/existingOpportunityId \? \{ opportunity: \{ id: existingOpportunityId \} \} : await createOpportunity\(/);
    expect(HANDLER).toMatch(/payload\.submissionId \? submissionMarker\(payload\.submissionId\)/);
  });

  it("the form keeps one ID across retries instead of making a new one per click", () => {
    expect(FORM).toMatch(/const \[submissionId\] = useState\(\(\) => crypto\.randomUUID\(\)\)/);
    expect(FORM).not.toMatch(/submissionId: crypto\.randomUUID\(\)/);
  });
});

describe("2. The 6+ months timeframe maps", () => {
  it("every timeframe the form offers is in the handler's map, and the old value still maps", () => {
    const offered = [...FORM.matchAll(/<option value="([^"]+)">/g)].map((m) => m[1]);
    const timelineBlock = HANDLER.slice(HANDLER.indexOf("const TIMELINE_MAP"), HANDLER.indexOf("const BUDGET_AUTH_MAP"));
    for (const v of ["specific-date", "within-30", "31-90", "3-6-months", "6-plus-months", "unknown"]) {
      expect(offered).toContain(v);
      expect(timelineBlock).toContain(`"${v}":`);
    }
    expect(offered).not.toContain("6-plus");
    expect(timelineBlock).toMatch(/"6-plus": "6\+ Months"/);
  });
});

describe("3. The Find Your Next ShIFt tag is kept", () => {
  it("the tag the form sends is on the handler's allowlist", () => {
    expect(FORM).toContain('["contact-form", "pathfinder-quiz"]');
    const allow = HANDLER.slice(HANDLER.indexOf("const ALLOWED_TAGS"), HANDLER.indexOf("const COURSE_LAUNCH_TAG"));
    expect(allow).toContain('"pathfinder-quiz"');
  });
});

describe("4. A specific date needs a date", () => {
  it("accepts only real YYYY-MM-DD dates", () => {
    expect(isCalendarDate("2027-03-15")).toBe(true);
    expect(isCalendarDate("2024-02-29")).toBe(true);
    for (const bad of [undefined, "", "2027-02-30", "2027-13-01", "03/15/2027", "2027-3-5", "soon"]) {
      expect(isCalendarDate(bad), String(bad)).toBe(false);
    }
  });

  it("the handler rejects 'specific-date' without a valid date", () => {
    expect(HANDLER).toMatch(/\.refine\(\(b\) => b\.timeline !== "specific-date" \|\| isCalendarDate\(b\.specificDate\)/);
  });

  it("the form requires the date before it submits", () => {
    expect(FORM).toMatch(/timeline === "specific-date" && !specificDate\) errors\.specificDate = true/);
    expect(FORM).toContain("Please pick your date");
  });
});
