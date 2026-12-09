// Updates a contact that already exists, for the five free-resource opt-ins (burnout,
// communicator styles, kick the habit, passenger to pilot, Stoic field guide).
// PPS Admin, 2026-12-09: "Yes, fix all five now." The rules are in contact-submission.ts.
import { optinExistingContactUpdate } from "./contact-submission.ts";

const GHL_BASE = "https://services.leadconnectorhq.com";

export async function updateExistingOptinContact(
  headers: Record<string, string>,
  contactId: string,
  input: { tags: string[]; newsletterTag: string; sourceFieldId: string; sourceLabel: string },
): Promise<void> {
  // The duplicate search returns a partial contact, so read the full record first.
  const fullRes = await fetch(`${GHL_BASE}/contacts/${contactId}`, { method: "GET", headers });
  if (!fullRes.ok) {
    console.error("GHL contact read error:", fullRes.status, await fullRes.text());
    throw new Error(`Failed to read contact: ${fullRes.status}`);
  }
  const full = (await fullRes.json())?.contact ?? {};
  const { body, newsletterHeld } = optinExistingContactUpdate(full, input);
  if (newsletterHeld) console.log("Newsletter request held for confirmation: email DND is on");

  const updateRes = await fetch(`${GHL_BASE}/contacts/${contactId}`, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
  });
  if (!updateRes.ok) {
    console.error("GHL contact update error:", updateRes.status, await updateRes.text());
    throw new Error(`Failed to update contact: ${updateRes.status}`);
  }
}
