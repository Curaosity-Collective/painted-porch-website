// GHL "Opportunity Type" (opportunity.opportunity_type, field 4bW0BosVuYgBjkLwpV75): the options GHL holds,
// read 2026-12-10, with "Clarity Call" renamed by PPS Admin to "Decision Clarity Session" ("I'll rename
// Clarity Call", 2026-12-10). A value that isn't one of these is stored but matches no option, so the lead
// drops out of GHL's filters (the Appraisal was written as "Blue Door", which GHL never had).
export const GHL_OPPORTUNITY_TYPE_OPTIONS = [
  "Decision Clarity Session",
  "Organizational Appraisal",
  "Strategic Advisory",
  "Retained Advisory",
  "Assessment",
  "Speaking/Workshop",
  "Coaching (1:1)",
  "Leader Lab",
  "Partnership",
  "General/Other",
] as const;

// Contact-form interest value → GHL option (PPS Admin, 2026-12-10: "Build the PR with those mappings").
export const INTEREST_TO_OPPORTUNITY_TYPE: Record<string, (typeof GHL_OPPORTUNITY_TYPE_OPTIONS)[number]> = {
  "assessments": "Assessment",
  "self-paced": "General/Other",
  "leadership-lab": "Leader Lab",
  "Clarity Call": "Decision Clarity Session",
  "blue-door": "Organizational Appraisal",
  "workshops": "Speaking/Workshop",
  "strategic-partnership": "Partnership",
  "organizational-advisory": "Retained Advisory",
  "1on1-advisory": "Coaching (1:1)",
  "speaking": "Speaking/Workshop",
  "general": "General/Other",
};

// Unique options for the chosen interests (two choices can share one option).
export function opportunityTypes(interests: readonly string[]): string[] {
  return [...new Set(interests.map((i) => INTEREST_TO_OPPORTUNITY_TYPE[i] ?? "General/Other"))];
}
