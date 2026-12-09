import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  NEWSLETTER_CONFIRM_TAG,
  NEWSLETTER_NEW_CONTACT_DND,
  emailDndOn,
  existingContactAdditions,
  mergeTags,
} from "../../supabase/functions/_shared/contact-submission";

/**
 * PPS Admin, 2026-12-09: "Yes, fix the overwrite now." An unverified contact-form submission
 * may add to an existing contact but never overwrite or remove what is there. Also: a
 * newsletter tick was turning email do-not-disturb ON, because GHL reads "active" as blocked.
 */

const NEWS = "newsletter";
const add = (existing: Parameters<typeof existingContactAdditions>[0], input: Partial<Parameters<typeof existingContactAdditions>[1]> = {}) =>
  existingContactAdditions(existing, { tags: ["contact-form"], newsletterTag: NEWS, ...input });

describe("Existing contacts: add, never overwrite", () => {
  it("keeps every existing tag and adds the new ones once", () => {
    const r = add({ tags: ["client-active", "Contact-Form", "vip"] }, { tags: ["contact-form", "pathfinder-quiz"] });
    expect(r.tags).toEqual(["client-active", "Contact-Form", "vip", "pathfinder-quiz"]);
  });

  it("fills phone and company only when the record has none", () => {
    expect(add({ phone: "+1 555 0100", companyName: "Acme" }, { phone: "999", company: "Other" })).not.toHaveProperty("phone");
    expect(add({ phone: "+1 555 0100", companyName: "Acme" }, { phone: "999", company: "Other" })).not.toHaveProperty("companyName");
    const r = add({ phone: "", companyName: undefined }, { phone: " 555 0199 ", company: " Initech " });
    expect(r.phone).toBe("555 0199");
    expect(r.companyName).toBe("Initech");
  });

  it("never returns names, email or do-not-disturb", () => {
    const r = add({ dnd: true }, { newsletter: true });
    for (const k of ["firstName", "lastName", "email", "dnd", "dndSettings"]) expect(r).not.toHaveProperty(k);
  });

  it("the handler's update sends only the additions", () => {
    const src = readFileSync(join(process.cwd(), "supabase/functions/submit-ghl-lead/index.ts"), "utf-8");
    const block = src.slice(src.indexOf("  if (existingContact) {"), src.indexOf("  } else {\n    // Contact does NOT exist"));
    expect(block).toContain("existingContactAdditions(full,");
    for (const banned of ["firstName:", "lastName:", "email:", "dndSettings", ".dnd ="]) expect(block).not.toContain(banned);
    expect(block).toMatch(/fetch\(`\$\{GHL_BASE\}\/contacts\/\$\{contactId\}`, \{ method: "GET"/);
  });
});

describe("Newsletter tick and do-not-disturb", () => {
  it("reads GHL's DND the way GHL does: active or permanent blocks, as does global dnd", () => {
    expect(emailDndOn({ dndSettings: { Email: { status: "active" } } })).toBe(true);
    expect(emailDndOn({ dndSettings: { email: { status: "permanent" } } })).toBe(true);
    expect(emailDndOn({ dnd: true })).toBe(true);
    expect(emailDndOn({ dndSettings: { Email: { status: "inactive" } } })).toBe(false);
    expect(emailDndOn({})).toBe(false);
  });

  it("an existing contact with email DND off just gets the newsletter tag", () => {
    const r = add({ tags: ["a"] }, { newsletter: true });
    expect(r.newsletterHeld).toBe(false);
    expect(r.tags).toEqual(["a", "contact-form", NEWS]);
  });

  it("an existing contact with email DND on keeps it, and is tagged for the Sales Lead to confirm", () => {
    const r = add({ tags: ["a"], dndSettings: { Email: { status: "active" } } }, { newsletter: true, tags: ["contact-form", NEWS] });
    expect(r.newsletterHeld).toBe(true);
    expect(r.tags).toEqual(["a", "contact-form", NEWSLETTER_CONFIRM_TAG]);
    expect(r.tags).not.toContain(NEWS);
  });

  it("a new contact who ticks the box has email allowed, not blocked", () => {
    expect(NEWSLETTER_NEW_CONTACT_DND.Email.status).toBe("inactive");
    const src = readFileSync(join(process.cwd(), "supabase/functions/submit-ghl-lead/index.ts"), "utf-8");
    expect(src).toContain("createBody.dndSettings = NEWSLETTER_NEW_CONTACT_DND;");
    expect(src).not.toMatch(/Email:\s*\{\s*status:\s*"active"\s*\}/);
  });

  it("mergeTags ignores blanks and non-strings", () => {
    expect(mergeTags(["x", "", 3, " y "], ["X", "z"])).toEqual(["x", "y", "z"]);
    expect(mergeTags(undefined, ["z"])).toEqual(["z"]);
  });
});
