export const INQUIRY_RESPONSE_HOURS = { min: 24, max: 48 };

// PPS-DEC-0006 (amended 2026-12-09): inquiries go to the matching sales address, never team@
// (team@ is for active clients). speaking@ takes speaking inquiries (the contact form's speaking
// choice covers events, keynotes and podcasts) and press; shift@ is the first touch for everything
// else. A submission that ticks speaking and anything else goes to shift@, which can forward it
// (PPS Admin, 2026-12-10).
export const SALES_INBOX = { shift: 'shift@onthepaintedporch.com', speaking: 'speaking@onthepaintedporch.com' } as const;
export const SALES_REPLY_TO = new Set<string>(Object.values(SALES_INBOX));
export function salesInboxFor(interests: readonly string[] | undefined): string {
  const chosen = (interests ?? []).filter(Boolean);
  return chosen.length > 0 && chosen.every((i) => i === 'speaking') ? SALES_INBOX.speaking : SALES_INBOX.shift;
}

interface EmailClient {
  functions: { invoke: (name: string, options: { body: Record<string, unknown>; headers: Record<string, string> }) => Promise<{ data: any; error: any }> };
}

// The next step a visitor is told, by what they chose (interim: PPS-DEC-0071 and -0078 interim
// amendments, 2026-12-10). Raw interest values from the contact form.
export const NEXT_STEP = {
  appraisal: "We'll review your inquiry and email you within 24–48 business hours to set a 15-minute call to confirm scope and next steps.",
  session: "We'll email you within 24–48 business hours with next steps for your Decision Clarity Session.",
} as const;
export function nextStepFor(interests: readonly string[] | undefined): string | undefined {
  const chosen = interests ?? [];
  if (chosen.includes('blue-door')) return NEXT_STEP.appraisal;
  if (chosen.includes('Clarity Call')) return NEXT_STEP.session;
  return undefined;
}

// What a person reads in the receipt and the sales notice: the contact form's own labels, never the GHL
// option values (ghl-opportunity-type.ts; before 2026-12-10 those read "Blue Door" and "Clarity Call"; PPS Admin,
// 2026-12-10: "The email details still say Blue Door and Clarity Call"). Raw contact-form values.
export const INTEREST_LABELS: Record<string, string> = {
  "assessments": "Assessments",
  "self-paced": "Self-Paced Learning",
  "leadership-lab": "Leadership Lab",
  "Clarity Call": "Decision Clarity Session",
  "blue-door": "Organizational Appraisal",
  "workshops": "Team Workshops",
  "strategic-partnership": "Strategic Partnership",
  "organizational-advisory": "Organizational Advisory",
  "1on1-advisory": "1:1 Coaching",
  "speaking": "Speaking",
  "general": "General Inquiry/Other",
};
export function interestLabels(interests: readonly string[] | undefined): string[] | undefined {
  return interests?.length ? interests.map((i) => INTEREST_LABELS[i] ?? i) : undefined;
}

export function inquiryReceiptData(input: Record<string, any>) {
  return {
    firstName: input.firstName, lastName: input.lastName, email: input.email,
    phone: input.phone, company: input.organization ?? input.company,
    inquiryType: input.inquiryType, inquiryFor: input.inquiryFor, interests: input.interests,
    message: input.message, budgetAuthority: input.budgetAuthority, budgetRange: input.budgetRange,
    timeline: input.timeline, specificDate: input.specificDate, newsletter: input.newsletter,
    consent: input.consent === true ? 'I agree to be contacted about this inquiry.' : undefined,
    nextStep: input.nextStep,
  };
}

// A saved inquiry stays saved even when delivery is suppressed or unavailable.
// replyTo: the sales address a reply to the receipt should reach (PPS-DEC-0006), not support@.
export async function queueInquiryReceipt(client: EmailClient, serviceKey: string, input: Record<string, any>, eventId: string, replyTo: string = SALES_INBOX.shift) {
  try {
    const { data, error } = await client.functions.invoke('send-transactional-email', {
      headers: { Authorization: `Bearer ${serviceKey}` },
      body: { templateName: 'contact-confirmation', recipientEmail: input.email,
        idempotencyKey: `inquiry-receipt-${eventId}`, templateData: inquiryReceiptData(input), replyTo },
    });
    if (data?.reason === 'email_suppressed') return 'suppressed';
    if (!error && data?.success === true && data?.queued === true) return 'queued';
    console.error('Inquiry receipt not queued');
  } catch { console.error('Inquiry receipt handoff failed'); }
  return 'failed';
}