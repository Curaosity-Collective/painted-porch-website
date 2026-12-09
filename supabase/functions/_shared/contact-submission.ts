// Pure helpers for the website contact form's handler (submit-ghl-lead). No imports, so the
// unit tests can load this file directly. Approved fixes: PPS Admin, 2026-12-09,
// "Fix the four defects now? Yes".

/** A real calendar date written YYYY-MM-DD (rejects 2026-02-30). */
export function isCalendarDate(value: string | undefined): boolean {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

export function submissionMarker(submissionId: string): string {
  return `Submission: ${submissionId}`;
}

type OpportunityLike = {
  id?: string;
  customFields?: Array<{ fieldValueString?: unknown; fieldValue?: unknown; field_value?: unknown }>;
};

/** The opportunity a submission already created, if any (same check as submit-press-inquiry). */
export function findSubmittedOpportunity(opportunities: OpportunityLike[] | undefined, submissionId: string): string | undefined {
  const marker = submissionMarker(submissionId);
  return opportunities?.find((o) =>
    o.customFields?.some((f) => String(f.fieldValueString ?? f.fieldValue ?? f.field_value ?? "").includes(marker)),
  )?.id;
}
