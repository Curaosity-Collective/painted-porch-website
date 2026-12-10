import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  NEWSLETTER_CONFIRM_TAG,
  hasCustomFieldValue,
  optinExistingContactUpdate,
} from "../../supabase/functions/_shared/contact-submission";

/**
 * PPS Admin, 2026-12-09: "Yes, fix all five now." The five free-resource opt-ins set GHL email
 * do-not-disturb to "active", which blocks email, and overwrote existing contacts.
 */

const FUNCTIONS = ["burnout", "communicator-styles", "kick-habit", "pilot-training", "stoic-field-guide"].map(
  (n) => `supabase/functions/submit-${n}-optin/index.ts`,
);
const SRC = "A28bKAM3DFGCczH7ck28";
const input = { tags: ["Kick Habit Replay", "newsletter"], newsletterTag: "newsletter", sourceFieldId: SRC, sourceLabel: "Kick the Habit Replay" };

describe("Opt-in update for an existing contact", () => {
  it("merges tags, keeps names and DND out, and fills the source only when empty", () => {
    const { body, newsletterHeld } = optinExistingContactUpdate({ tags: ["client-active"] }, input);
    expect(newsletterHeld).toBe(false);
    expect(body.tags).toEqual(["client-active", "Kick Habit Replay", "newsletter"]);
    expect(body.customFields).toEqual([{ id: SRC, field_value: "Kick the Habit Replay" }]);
    for (const k of ["firstName", "lastName", "dnd", "dndSettings"]) expect(body).not.toHaveProperty(k);
  });

  it("keeps an existing source", () => {
    const { body } = optinExistingContactUpdate({ customFields: [{ id: SRC, value: "Website Contact" }] }, input);
    expect(body).not.toHaveProperty("customFields");
  });

  it("holds the newsletter for confirmation when email DND is on, and leaves DND alone", () => {
    const { body, newsletterHeld } = optinExistingContactUpdate({ dndSettings: { Email: { status: "active" } } }, input);
    expect(newsletterHeld).toBe(true);
    expect(body.tags).toEqual(["Kick Habit Replay", NEWSLETTER_CONFIRM_TAG]);
    expect(body).not.toHaveProperty("dndSettings");
  });

  it("hasCustomFieldValue matches by field ID and ignores blanks", () => {
    expect(hasCustomFieldValue({ customFields: [{ id: SRC, value: " " }] }, SRC)).toBe(false);
    expect(hasCustomFieldValue({ customFields: [{ id: "other", value: "x" }] }, SRC)).toBe(false);
    expect(hasCustomFieldValue({ customFields: [{ id: SRC, field_value: "x" }] }, SRC)).toBe(true);
  });
});

describe.each(FUNCTIONS)("%s", (file) => {
  const src = readFileSync(join(process.cwd(), file), "utf-8");

  it("never sets email DND to active", () => {
    expect(src).not.toMatch(/status:\s*["']active["']/);
    expect(src).toContain("dndSettings: NEWSLETTER_NEW_CONTACT_DND,");
  });

  it("updates an existing contact only through the shared no-overwrite helper", () => {
    expect(src).toContain("await updateExistingOptinContact(ghlHeaders(apiKey), contactId, {");
    expect(src.match(/method: "PUT"/g) ?? []).toHaveLength(0);
  });
});
