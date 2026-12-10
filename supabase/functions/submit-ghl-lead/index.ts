import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { NEWSLETTER_TAG } from "../_shared/newsletter.ts";
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { opportunityTypes } from '../_shared/ghl-opportunity-type.ts';
import { queueInquiryReceipt, inquiryReceiptData, salesInboxFor, nextStepFor, interestLabels } from '../_shared/inquiry-email.ts';
import {
  NEWSLETTER_NEW_CONTACT_DND,
  existingContactAdditions,
  findSubmittedOpportunity,
  isCalendarDate,
  submissionMarker,
  isDuplicatePhoneError,
  phoneHeldNote,
} from '../_shared/contact-submission.ts';

const submissionSchema = z.object({
  firstName: z.string().trim().min(1).max(100), lastName: z.string().trim().max(100).default(''),
  email: z.string().trim().email().max(255), phone: z.string().max(40).optional(), company: z.string().max(200).optional(),
  interests: z.array(z.string().max(100)).max(30).optional(), inquiryFor: z.array(z.string().max(100)).max(30).optional(),
  message: z.string().max(10000).optional(), budgetAuthority: z.string().max(100).optional(), budgetRange: z.string().max(100).optional(),
  timeline: z.string().max(100).optional(), specificDate: z.string().max(100).optional(), newsletter: z.boolean().optional(),
  tags: z.array(z.string().max(100)).max(30).optional(), skipOpportunity: z.boolean().optional(), submissionId: z.string().uuid().optional(),
}).refine((b) => b.timeline !== "specific-date" || isCalendarDate(b.specificDate), {
  // "I have a specific date" needs the date itself (PPS Admin, 2026-12-09).
  path: ["specificDate"], message: "A specific date needs a date (YYYY-MM-DD).",
});



const GHL_BASE = "https://services.leadconnectorhq.com";
const GHL_VERSION = "2021-07-28";

interface GHLHeaders {
  Authorization: string;
  "Content-Type": string;
  Version: string;
}

interface GHLCustomField {
  key?: string;
  id?: string;
  field_value: string | string[];
}

function ghlHeaders(apiKey: string): GHLHeaders {
  return {
    Authorization: `Bearer ${apiKey}`,
    "Content-Type": "application/json",
    Version: GHL_VERSION,
  };
}

// ── Tag allowlist ───────────────────────────────────────────────────────
// Tags are forwarded to GHL and can trigger marketing automations, so we
// only accept a fixed set plus the dynamic `course-launch-<slug>` pattern.
const ALLOWED_TAGS = new Set<string>([
  "contact-form",
  NEWSLETTER_TAG,
  "Change Roadmap",
  "ChangeComms",
  "Strategic Canvas",
  "WFH Mini Course",
  "found it charity",
  "stractical-waitlist",
  "course-launch-list",
  // The visitor chose to include their Find Your Next ShIFt answers (PPS Admin, 2026-12-09:
  // "Fix the four defects now? Yes"). Listed in the PPS GHL Conversion Register.
  "pathfinder-quiz",
]);
const COURSE_LAUNCH_TAG = /^course-launch-[a-z0-9-]{1,64}$/;

function sanitizeTags(input: unknown): string[] {
  if (!Array.isArray(input)) return ["contact-form"];
  const cleaned = input
    .filter((t): t is string => typeof t === "string")
    .map((t) => t.trim())
    .filter((t) => t.length > 0 && t.length <= 80)
    .filter((t) => ALLOWED_TAGS.has(t) || COURSE_LAUNCH_TAG.test(t));
  return cleaned.length > 0 ? cleaned : ["contact-form"];
}

// ── Value Mappings: Form → GHL ──────────────────────────────────────────

const SCOPE_MAP: Record<string, string> = {
  "Yourself": "Self",
  "Team / Department": "Team/Department",
  "Company": "Company",
  "Someone Else": "Someone Else",
};

const BUDGET_MAP: Record<string, string> = {
  "less-than-1000": "Less than $1,000",
  "1000-4999": "$1,000-$4,999",
  "5000-7999": "$5,000-$7,999",
  "8000-14999": "$8,000-$14,999",
  "15000-plus": "$15,000+",
};

const TIMELINE_MAP: Record<string, string> = {
  "specific-date": "Specific Date",
  "within-30": "Within 30 Days",
  "31-90": "31-90 Days",
  "3-6-months": "3-6 Months",
  "6-plus-months": "6+ Months",
  // Older forms sent "6-plus"; still mapped so a page opened before the fix lands correctly.
  "6-plus": "6+ Months",
  "unknown": "Unknown",
};

const BUDGET_AUTH_MAP: Record<string, string> = {
  "yes": "Yes",
  "no": "No",
};

function mapValues(values: string[], map: Record<string, string>): string[] {
  return values.map((v) => map[v] ?? v);
}

function mapValue(value: string, map: Record<string, string>): string {
  return map[value] ?? value;
}

function todayForGHL(): string {
  // Use America/Phoenix (no daylight saving time)
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Phoenix" });
}

// GHL Custom Field IDs (from location custom fields API)
const GHL_FIELD_IDS = {
  status: "Jyw2gDBVh3Y0RsaXUpBd",
  contact_source: "A28bKAM3DFGCczH7ck28",
  first_contact_date: "410RQnsoOeKEcmKVJw7i",
};

// Brand value for every website-generated record
const PPS_BRAND = "Painted Porch Strategies";

function buildContactCustomFields(payload: {
  setStatus?: boolean;
  setFirstContactDate?: boolean;
  setFirstTouchBrand?: boolean;
}): GHLCustomField[] {
  const customFields: GHLCustomField[] = [];

  if (payload.setStatus) {
    customFields.push({ id: GHL_FIELD_IDS.status, field_value: "New" });
  }

  customFields.push({ id: GHL_FIELD_IDS.contact_source, field_value: "Website Contact" });

  // Contact-level brand is always Painted Porch Strategies from this site
  customFields.push({ key: "brands", field_value: PPS_BRAND });

  // First-touch brand is write-once: only set when it has no value yet
  if (payload.setFirstTouchBrand) {
    customFields.push({ key: "first_touch_brand", field_value: PPS_BRAND });
  }

  if (payload.setFirstContactDate) {
    const firstContactDate = todayForGHL();
    customFields.push({ id: GHL_FIELD_IDS.first_contact_date, field_value: firstContactDate });
  }

  return customFields;
}

// Best-effort check for an already-populated custom field on an existing contact.
// GHL returns custom fields with varying shapes; we only treat a field as
// populated when we can positively identify it by key AND it has a value.
function hasPopulatedCustomField(
  contact: Record<string, unknown> | null,
  key: string,
): boolean {
  const fields = (contact?.customFields ?? contact?.customField) as
    | Array<Record<string, unknown>>
    | undefined;
  if (!Array.isArray(fields)) return false;
  return fields.some((f) => {
    const fieldKey = String(f.key ?? f.fieldKey ?? "");
    if (!fieldKey.endsWith(key)) return false;
    const value = f.value ?? f.field_value;
    return Array.isArray(value) ? value.length > 0 : String(value ?? "").trim() !== "";
  });
}


// ── Step 1: Upsert Contact ──────────────────────────────────────────────
async function upsertContact(
  apiKey: string,
  locationId: string,
  payload: {
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    company?: string;
    newsletter?: boolean;
    tags?: string[];
  }
) {
  const contactTags = [...sanitizeTags(payload.tags)];
  if (payload.newsletter) {
    contactTags.push(NEWSLETTER_TAG);
  }

  // Search for existing contact by email
  const searchRes = await fetch(
    `${GHL_BASE}/contacts/search/duplicate?locationId=${locationId}&email=${encodeURIComponent(payload.email)}`,
    { method: "GET", headers: ghlHeaders(apiKey) }
  );

  let existingContact: Record<string, unknown> | null = null;

  if (searchRes.ok) {
    const searchData = await searchRes.json();
    if (searchData?.contact?.id) {
      existingContact = searchData.contact;
    }
  }

  if (existingContact) {
    // Contact EXISTS. The form doesn't prove who sent it, so add to the record and never overwrite
    // or remove: tags merge, phone and company fill only empty fields, names and do-not-disturb
    // stay as they are (PPS Admin, 2026-12-09: "Yes, fix the overwrite now."). The duplicate
    // search returns a partial contact, so read the full record first.
    const contactId = existingContact.id as string;
    const fullRes = await fetch(`${GHL_BASE}/contacts/${contactId}`, { method: "GET", headers: ghlHeaders(apiKey) });
    if (!fullRes.ok) {
      const errText = await fullRes.text();
      console.error("GHL contact read error:", fullRes.status, errText);
      throw new Error(`Failed to read contact: ${fullRes.status}`);
    }
    const full = ((await fullRes.json())?.contact ?? existingContact) as Record<string, unknown>;

    const additions = existingContactAdditions(full, {
      phone: payload.phone,
      company: payload.company,
      newsletter: payload.newsletter,
      tags: sanitizeTags(payload.tags),
      newsletterTag: NEWSLETTER_TAG,
    });
    if (additions.newsletterHeld) console.log("Newsletter request held for confirmation: email DND is on");

    const updateBody: Record<string, unknown> = {
      tags: additions.tags,
      customFields: buildContactCustomFields({
        setStatus: false,
        setFirstContactDate: false,
        // Write-once: only stamp first_touch_brand when it is still empty
        setFirstTouchBrand: !hasPopulatedCustomField(full, "first_touch_brand"),
      }),
    };
    if (additions.phone) updateBody.phone = additions.phone;
    if (additions.companyName) updateBody.companyName = additions.companyName;

    // Only set source if existing source is blank/empty
    const existingSource = full.source as string | undefined;
    if (!existingSource || existingSource.trim() === "") {
      updateBody.source = "Website Contact";
    }

    let updateRes = await fetch(`${GHL_BASE}/contacts/${contactId}`, {
      method: "PUT",
      headers: ghlHeaders(apiKey),
      body: JSON.stringify(updateBody),
    });
    let phoneHeld: string | undefined;
    if (!updateRes.ok && updateBody.phone) {
      const firstErr = await updateRes.text();
      if (isDuplicatePhoneError(updateRes.status, firstErr)) {
        phoneHeld = updateBody.phone as string;
        delete updateBody.phone;
        console.log("Phone already on another GHL contact; updating without it");
        updateRes = await fetch(`${GHL_BASE}/contacts/${contactId}`, {
          method: "PUT",
          headers: ghlHeaders(apiKey),
          body: JSON.stringify(updateBody),
        });
      } else {
        updateRes = new Response(firstErr, { status: updateRes.status });
      }
    }

    if (!updateRes.ok) {
      const errText = await updateRes.text();
      console.error("GHL contact update error:", updateRes.status, errText);
      throw new Error(`Failed to update contact: ${updateRes.status} ${errText}`);
    }

    return { contactId, isNew: false, phoneHeld };
  } else {
    // Contact does NOT exist — create new
    const createBody: Record<string, unknown> = {
      locationId,
      firstName: payload.firstName.trim(),
      lastName: payload.lastName.trim(),
      email: payload.email.trim(),
      tags: contactTags,
      source: "Website Contact",
      customFields: buildContactCustomFields({
        setStatus: true,
        setFirstContactDate: true,
        setFirstTouchBrand: true,
      }),
    };

    if (payload.phone) createBody.phone = payload.phone.trim();
    if (payload.company) createBody.companyName = payload.company.trim();

    if (payload.newsletter) {
      // In GHL, an "active" DND status blocks the channel, so the old "active" here turned email
      // OFF for everyone who ticked the box (seen in testing, PPS Admin, 2026-12-09).
      // "inactive" allows email.
      createBody.dnd = false;
      createBody.dndSettings = NEWSLETTER_NEW_CONTACT_DND;
    }

    let createRes = await fetch(`${GHL_BASE}/contacts/`, {
      method: "POST",
      headers: ghlHeaders(apiKey),
      body: JSON.stringify(createBody),
    });
    let phoneHeld: string | undefined;
    if (!createRes.ok && createBody.phone) {
      const firstErr = await createRes.text();
      if (isDuplicatePhoneError(createRes.status, firstErr)) {
        phoneHeld = createBody.phone as string;
        delete createBody.phone;
        console.log("Phone already on another GHL contact; creating without it");
        createRes = await fetch(`${GHL_BASE}/contacts/`, {
          method: "POST",
          headers: ghlHeaders(apiKey),
          body: JSON.stringify(createBody),
        });
      } else {
        createRes = new Response(firstErr, { status: createRes.status });
      }
    }

    if (!createRes.ok) {
      const errText = await createRes.text();
      console.error("GHL contact create error:", createRes.status, errText);
      throw new Error(`Failed to create contact: ${createRes.status} ${errText}`);
    }

    const createData = await createRes.json();
    const contactId = createData?.contact?.id;
    if (!contactId) {
      throw new Error("No contact ID returned from GHL create");
    }

    return { contactId, isNew: true, phoneHeld };
  }
}

// ── Step 2: Lookup pipeline & stage by name ─────────────────────────────
async function findPipelineAndStage(
  apiKey: string,
  locationId: string,
  pipelineName: string,
  stageName: string
): Promise<{ pipelineId: string; stageId: string }> {
  const res = await fetch(
    `${GHL_BASE}/opportunities/pipelines?locationId=${locationId}`,
    { method: "GET", headers: ghlHeaders(apiKey) }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Failed to fetch pipelines: ${res.status} ${errText}`);
  }

  const data = await res.json();
  const pipelines = data?.pipelines ?? [];

  const pipeline = pipelines.find(
    (p: { name: string }) => p.name.toLowerCase() === pipelineName.toLowerCase()
  );
  if (!pipeline) {
    throw new Error(`Pipeline "${pipelineName}" not found. Available: ${pipelines.map((p: { name: string }) => p.name).join(", ")}`);
  }

  const stages = pipeline.stages ?? [];
  const stage = stages.find(
    (s: { name: string }) => s.name.toLowerCase() === stageName.toLowerCase()
  );
  if (!stage) {
    throw new Error(`Stage "${stageName}" not found in pipeline "${pipelineName}". Available: ${stages.map((s: { name: string }) => s.name).join(", ")}`);
  }

  return { pipelineId: pipeline.id, stageId: stage.id };
}

// ── Step 3: Create Opportunity ──────────────────────────────────────────
// ── Retry guard: one opportunity per submission ─────────────────────────
async function findExistingOpportunityForSubmission(
  apiKey: string,
  locationId: string,
  contactId: string,
  pipelineId: string,
  submissionId: string,
): Promise<string | undefined> {
  const res = await fetch(
    `${GHL_BASE}/opportunities/search?location_id=${encodeURIComponent(locationId)}&contact_id=${encodeURIComponent(contactId)}&pipeline_id=${encodeURIComponent(pipelineId)}&limit=100`,
    { method: "GET", headers: ghlHeaders(apiKey) },
  );
  if (!res.ok) {
    // Fail open: a lost inquiry costs more than a possible duplicate.
    console.error("GHL opportunity search error:", res.status);
    return undefined;
  }
  const data = await res.json();
  return findSubmittedOpportunity(data?.opportunities, submissionId);
}

async function createOpportunity(
  apiKey: string,
  locationId: string,
  contactId: string,
  pipelineId: string,
  stageId: string,
  payload: {
    firstName: string;
    lastName: string;
    message?: string;
    interests?: string[];
    inquiryFor?: string[];
    budgetAuthority?: string;
    budgetRange?: string;
    timeline?: string;
    specificDate?: string;
    company?: string;
    submissionId?: string;
    phoneHeld?: string;
  }
) {
  const namePart = payload.company
    ? `${payload.company}_${payload.firstName} ${payload.lastName}`
    : `${payload.firstName} ${payload.lastName}`;
  const opportunityName = `Website Lead: ${namePart}`;

  const customFields: GHLCustomField[] = [];

  // Brand is always Painted Porch Strategies for website-generated opportunities
  customFields.push({ key: "brands", field_value: PPS_BRAND });

  // The submission ID rides at the end of the details, as on the Press Kit form, so a retried
  // submission finds the opportunity it already made instead of opening a second one.
  const details = [payload.message, payload.phoneHeld ? phoneHeldNote(payload.phoneHeld) : undefined, payload.submissionId ? submissionMarker(payload.submissionId) : undefined]
    .filter(Boolean)
    .join("\n\n");
  if (details) {
    customFields.push({ key: "contact_form_details", field_value: details });
  }
  if (payload.interests?.length) {
    customFields.push({ key: "opportunity_type", field_value: opportunityTypes(payload.interests) });
  }
  if (payload.inquiryFor?.length) {
    const mapped = mapValues(
      Array.isArray(payload.inquiryFor) ? payload.inquiryFor : [payload.inquiryFor],
      SCOPE_MAP
    );
    customFields.push({ key: "opportunity_for", field_value: mapped });
  }
  if (payload.budgetAuthority) {
    customFields.push({ key: "budget_authority", field_value: mapValue(payload.budgetAuthority, BUDGET_AUTH_MAP) });
  }
  if (payload.budgetRange) {
    customFields.push({ key: "estimated_budget", field_value: mapValue(payload.budgetRange, BUDGET_MAP) });
  }
  if (payload.timeline) {
    customFields.push({ key: "estimated_timeline", field_value: mapValue(payload.timeline, TIMELINE_MAP) });
  }
  if (payload.specificDate) {
    customFields.push({ key: "timeframe_date", field_value: payload.specificDate });
  }


  const body = {
    locationId,
    pipelineId,
    pipelineStageId: stageId,
    contactId,
    name: opportunityName,
    status: "open",
    source: "Website Contact",
    customFields,
  };

  const res = await fetch(`${GHL_BASE}/opportunities/`, {
    method: "POST",
    headers: ghlHeaders(apiKey),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("GHL opportunity create error:", res.status, errText);
    throw new Error(`Failed to create opportunity: ${res.status} ${errText}`);
  }

  return await res.json();
}

// ── Step 4: Associate Opportunity with Company ─────────────────────────
const GHL_ASSOCIATION_ID = "69cc4bb60fa9b3bf47b68d4a";

async function findCompanyByName(
  apiKey: string,
  locationId: string,
  companyName: string
): Promise<string | null> {
  const searchUrl = `${GHL_BASE}/businesses/search?locationId=${locationId}`;
  const res = await fetch(searchUrl, {
    method: "GET",
    headers: ghlHeaders(apiKey),
  });

  if (!res.ok) {
    console.error("GHL company search error:", res.status, await res.text());
    return null;
  }

  const data = await res.json();
  const businesses = data?.businesses ?? [];

  // Exact match (case-insensitive)
  const match = businesses.find(
    (b: { name: string }) => b.name.toLowerCase() === companyName.trim().toLowerCase()
  );

  return match?.id ?? null;
}

async function associateOpportunityWithCompany(
  apiKey: string,
  locationId: string,
  associationId: string,
  opportunityId: string,
  companyId: string
) {
  const body = {
    associationId,
    firstRecordId: companyId,
    secondRecordId: opportunityId,
    locationId,
  };

  const res = await fetch(`${GHL_BASE}/associations/relations`, {
    method: "POST",
    headers: ghlHeaders(apiKey),
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    console.error("GHL association create error:", res.status, errText);
    return null;
  }

  return await res.json();
}

// ── Main handler ────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const parsed = submissionSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return new Response(JSON.stringify({ error: 'Please check the inquiry fields.' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    const body = parsed.data;
    const {
      firstName,
      lastName,
      email,
      phone,
      company,
      interests,
      inquiryFor,
      message,
      budgetAuthority,
      budgetRange,
      timeline,
      specificDate,
      newsletter,
      tags,
      skipOpportunity,
      submissionId,
    } = body;

    if (!firstName || !email) {
      return new Response(JSON.stringify({ error: "firstName and email are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // The inquiry is never wholly rejected (PPS Admin, 2026-12-10: "It should never wholly reject a
    // submittal"). If GHL fails, the sales inbox still gets the notice, marked so the team adds the
    // lead to GHL by hand, and the visitor still gets the receipt.
    let contactId: string | undefined;
    let ghlFailed = false;
    try {
      const apiKey = Deno.env.get("GHL_API_KEY");
      if (!apiKey) {
        throw new Error("GHL_API_KEY not configured");
      }

      const locationId = Deno.env.get("GHL_LOCATION_ID");
      if (!locationId) {
        throw new Error("GHL_LOCATION_ID not configured");
      }

      // ── 1. Upsert Contact ──
      const upserted = await upsertContact(apiKey, locationId, {
        firstName,
        lastName,
        email,
        phone,
        company,
        newsletter,
        tags: sanitizeTags(tags),
      });

      contactId = upserted.contactId;
      const phoneHeld = upserted.phoneHeld;
      console.log("Contact upserted:", contactId);

      // ── 2-4. Create Opportunity (skip if flagged, e.g. waitlist-only) ──
      if (!skipOpportunity) {
        const pipelineId = 'wN61Lguggu7DpJjtDXzM';
        const stageId = '246523a0-051a-4ae5-869d-3bb6fd6ce679';

        console.log("Pipeline found:", pipelineId, "Stage:", stageId);

        const existingOpportunityId = submissionId
          ? await findExistingOpportunityForSubmission(apiKey, locationId, contactId, pipelineId, submissionId)
          : undefined;
        if (existingOpportunityId) console.log("Retried submission; opportunity already exists:", existingOpportunityId);

        const opportunity = existingOpportunityId ? { opportunity: { id: existingOpportunityId } } : await createOpportunity(
          apiKey,
          locationId,
          contactId,
          pipelineId,
          stageId,
          {
            firstName,
            lastName,
            message,
            interests,
            inquiryFor,
            budgetAuthority,
            budgetRange,
            timeline,
            specificDate,
            company,
            submissionId,
            phoneHeld,
          }
        );

        const opportunityId = opportunity?.opportunity?.id;
        console.log(existingOpportunityId ? "Opportunity reused:" : "Opportunity created:", opportunityId ?? "unknown");

        if (company && opportunityId && !existingOpportunityId) {
          const companyId = await findCompanyByName(apiKey, locationId, company);
          if (companyId) {
            const assocResult = await associateOpportunityWithCompany(
              apiKey,
              locationId,
              GHL_ASSOCIATION_ID,
              opportunityId,
              companyId
            );
            console.log("Opportunity-Company association:", assocResult ? "created" : "failed");
          } else {
            console.log("Company not found in GHL for association:", company);
          }
        }
      } else {
        console.log("Skipping opportunity creation (skipOpportunity=true)");
      }

    } catch (ghlErr) {
      ghlFailed = true;
      console.error("GHL write failed; inquiry kept and sent to the sales inbox:", ghlErr);
    }

    let confirmationStatus: string | undefined;
    // Resource/waitlist submissions share this legacy endpoint but are not work inquiries.
    if (!skipOpportunity && sanitizeTags(tags).includes('contact-form')) {
      const url = Deno.env.get('SUPABASE_URL'); const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (url && serviceKey) {
        const client = createClient(url, serviceKey);
        const eventId = body.submissionId ?? crypto.randomUUID();
        const receiptInput = { ...body, nextStep: nextStepFor(interests), interests: interestLabels(interests),
          inquiryFor: inquiryFor ? mapValues(inquiryFor, SCOPE_MAP) : undefined,
          budgetRange: budgetRange ? mapValue(budgetRange, BUDGET_MAP) : undefined,
          budgetAuthority: budgetAuthority ? mapValue(budgetAuthority, BUDGET_AUTH_MAP) : undefined,
          timeline: timeline ? mapValue(timeline, TIMELINE_MAP) : undefined };
        const salesInbox = salesInboxFor(interests);
        confirmationStatus = await queueInquiryReceipt(client, serviceKey, receiptInput, eventId, salesInbox);
        const { data, error } = await client.functions.invoke('send-transactional-email', {
          headers: { Authorization: `Bearer ${serviceKey}` }, body: { templateName: 'contact-notification',
            recipientEmail: salesInbox, idempotencyKey: `contact-notify-${eventId}`, templateData: inquiryReceiptData({ ...receiptInput, message: ghlFailed
              ? `NOT SAVED IN GHL: add this lead to GHL by hand.\n\n${receiptInput.message ?? ''}`
              : receiptInput.message }) },
        });
        if (error || data?.queued !== true) console.error('Contact notification not queued');
      } else { confirmationStatus = 'failed'; console.error('Inquiry email configuration unavailable'); }
    }
    // Only the contact form has the email fallback above; other callers still report a GHL failure.
    if (ghlFailed && !(!skipOpportunity && sanitizeTags(tags).includes('contact-form'))) {
      return new Response(JSON.stringify({ error: "Internal server error" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ success: true, contactId, confirmationStatus, ...(ghlFailed ? { ghlSaved: false } : {}) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(JSON.stringify({ error: "Internal server error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
