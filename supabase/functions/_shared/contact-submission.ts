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

// ── Existing contacts: add, never overwrite (PPS Admin, 2026-12-09: "Yes, fix the overwrite now.") ──
// An email typed into a form doesn't prove who sent it, so a match may add to the record but
// never replace or remove what is there (pps-ops-hub AGENTS.md, Client records).

/** Tag for a contact who ticked the newsletter box while their email do-not-disturb is on. */
export const NEWSLETTER_CONFIRM_TAG = "newsletter-request-confirm";

type ExistingContact = {
  tags?: unknown;
  phone?: unknown;
  companyName?: unknown;
  dnd?: unknown;
  dndSettings?: Record<string, { status?: unknown } | undefined> | null;
};

const filled = (v: unknown) => typeof v === "string" && v.trim() !== "";

/**
 * GHL blocks a channel when its status is "active" or "permanent", or when the global `dnd`
 * is true (marketplace.gohighlevel.com/docs/ghl/contacts/update-contact). Older API versions
 * spell the key "Email"; newer ones "email".
 */
export function emailDndOn(contact: ExistingContact | null | undefined): boolean {
  if (!contact) return false;
  if (contact.dnd === true) return true;
  const s = contact.dndSettings ?? {};
  return [s.Email?.status, s.email?.status].some((st) => st === "active" || st === "permanent");
}

/** Existing tags plus the new ones, case-insensitively de-duplicated, in their original order. */
export function mergeTags(existing: unknown, added: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of [...(Array.isArray(existing) ? existing : []), ...added]) {
    if (typeof t !== "string" || !t.trim()) continue;
    const k = t.trim().toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(t.trim());
  }
  return out;
}

/**
 * What an unverified submission may write to a contact that already exists: tags are merged,
 * phone and company fill only empty fields, names are left alone, and do-not-disturb is never
 * touched. A newsletter tick from someone whose email DND is on is recorded for the Sales Lead
 * to confirm instead of subscribing them.
 */
export function existingContactAdditions(
  existing: ExistingContact,
  input: { phone?: string; company?: string; newsletter?: boolean; tags: string[]; newsletterTag: string },
): { tags: string[]; phone?: string; companyName?: string; newsletterHeld: boolean } {
  const held = Boolean(input.newsletter) && emailDndOn(existing);
  const added = input.tags.filter((t) => !(held && t === input.newsletterTag));
  if (input.newsletter) added.push(held ? NEWSLETTER_CONFIRM_TAG : input.newsletterTag);
  const out: { tags: string[]; phone?: string; companyName?: string; newsletterHeld: boolean } = {
    tags: mergeTags(existing.tags, added),
    newsletterHeld: held,
  };
  if (input.phone?.trim() && !filled(existing.phone)) out.phone = input.phone.trim();
  if (input.company?.trim() && !filled(existing.companyName)) out.companyName = input.company.trim();
  return out;
}

/** A newsletter tick on a new contact allows email: Email DND "inactive" ("active" blocks it). */
export const NEWSLETTER_NEW_CONTACT_DND = { Email: { status: "inactive" } } as const;

/** True when a contact's custom field (matched by GHL field ID) already holds a value. */
export function hasCustomFieldValue(contact: { customFields?: unknown } | null | undefined, fieldId: string): boolean {
  const fields = Array.isArray(contact?.customFields) ? (contact!.customFields as Array<Record<string, unknown>>) : [];
  return fields.some((f) => {
    if (f.id !== fieldId) return false;
    const v = f.value ?? f.field_value;
    return Array.isArray(v) ? v.length > 0 : String(v ?? "").trim() !== "";
  });
}

/**
 * The update a free-resource opt-in may send for a contact that already exists (PPS Admin,
 * 2026-12-09: "Yes, fix all five now."). Every opt-in also subscribes to the newsletter, so:
 * tags merge, the newsletter tag is held for confirmation when email DND is on, names and DND
 * are never sent, and the source field is filled only when empty.
 */
export function optinExistingContactUpdate(
  existing: ExistingContact & { customFields?: unknown },
  input: { tags: string[]; newsletterTag: string; sourceFieldId: string; sourceLabel: string },
): { body: { tags: string[]; customFields?: Array<{ id: string; field_value: string }> }; newsletterHeld: boolean } {
  const a = existingContactAdditions(existing, {
    tags: input.tags,
    newsletter: true,
    newsletterTag: input.newsletterTag,
  });
  const body: { tags: string[]; customFields?: Array<{ id: string; field_value: string }> } = { tags: a.tags };
  if (!hasCustomFieldValue(existing, input.sourceFieldId)) {
    body.customFields = [{ id: input.sourceFieldId, field_value: input.sourceLabel }];
  }
  return { body, newsletterHeld: a.newsletterHeld };
}

/**
 * GHL refuses a contact create or update whose phone already belongs to another contact
 * ("This location does not allow duplicated contacts", matchingField "phone"). The form drops
 * the phone and keeps the inquiry instead (PPS Admin, 2026-12-10: "It should never wholly
 * reject a submittal"). The phone still reaches the team in the opportunity details.
 */
export function isDuplicatePhoneError(status: number, body: string): boolean {
  if (status !== 400) return false;
  return /duplicated contacts/i.test(body) && /"matchingField"\s*:\s*"phone"/.test(body);
}

/** The line added to the opportunity details when GHL would not take the phone. */
export function phoneHeldNote(phone: string): string {
  return `Phone given: ${phone} (GHL already has this number on another contact, so it was not saved to this contact).`;
}
