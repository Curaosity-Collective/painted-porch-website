// Envision ShIFt Organizational Appraisal: single source of truth for public naming, price, and
// where its calls to action go.
//
// Governing decisions (pps-ops-hub docs/decisions):
// - PPS-DEC-0018: public name; PPS-DEC-0082: two tiers, Introductory ($11,000, six interviews on a
//   defined question) and Full ($29,000, 8–12 cross-functional interviews). Prices from the PPS price
//   book (PPS-DEC-0033); the old single $24,000 price is retired.
// - PPS-DEC-0078: an appraisal inquiry goes to the Sales Lead's qualifying follow-up; the
//   Decision Clarity Session is no longer the required first step. Item 14 sets the
//   /envision-shift buttons: the main one opens the contact form for an appraisal inquiry, and
//   one text link offers the session to visitors still choosing their direction.
// - PPS-DEC-0066: the report is the P.A.T.H. Roadmap (formerly the P.A.T.H. Compass).
// - PPS-DEC-0017: the retired Blue Door's public sale is closed; every Blue Door
//   link goes to this appraisal's page.
// - PPS-DEC-0010: six interviews, three executives and three people from
//   mid-level through the frontline.
//
// Internal identifiers deliberately keep their legacy names (quiz key
// `blueDoor`, contact interest value `blue-door`; GHL files it as "Organizational Appraisal"):
// only client-facing words change.

export const EPIC_SHIFT_APPRAISAL = {
  /** Public offering name. */
  name: "Organizational Appraisal",
  /** Website name: the offer with its stage, so visitors know what it is and where it happens
   *  (PPS Admin, 2026-12-10). "Organizational Appraisal (via Envision ShIFt)" is the other allowed form. */
  publicName: "Envision ShIFt Organizational Appraisal",
  /** Canonical page ("Envision ShIFt"; "Epic" is dropped in titles and menus, PPS-DEC-0018). */
  path: "/envision-shift",
  /** Label for buttons that open the appraisal page. */
  ctaLabel: "Envision Epic ShIFt",
  /** The two tiers (PPS-DEC-0082). */
  tiers: {
    introductory: { name: "Introductory", priceUsd: 11000, priceDisplay: "$11,000" },
    full: { name: "Full", priceUsd: 29000, priceDisplay: "$29,000" },
  },
  /** Both prices, for the appraisal page. */
  tierPriceDisplay: "Introductory $11,000 · Full $29,000",
  /** Starting price, for cards elsewhere. */
  priceDisplay: "From $11,000",
  lowPriceUsd: 11000,
  highPriceUsd: 29000,
  /** Short scope line used on cards and summaries. */
  scope: "Interview-led, executives to the frontline",
  /** One-sentence description used on cards, quiz results and emails. */
  summary:
    "An interview-led organizational 360, from executives to the frontline, read out as your P.A.T.H. Roadmap.",
} as const;

/** What a Decision Clarity Session request is about, by the page it started from. */
export const CLARITY_CALL_TOPICS = {
  appraisal: "the Envision ShIFt Organizational Appraisal",
  architect: "Architect ShIFt",
  embody: "Embody ShIFt",
  path: "where we are on the P.A.T.H.",
} as const;
export type ClarityCallTopic = keyof typeof CLARITY_CALL_TOPICS;

/** The homepage's Decision Clarity Session section (price, what happens in the call, Amy's photo). */
export const CLARITY_CALL_SECTION_ID = "clarity-call";

/**
 * Where every "Start with a Decision Clarity Session" outside the homepage goes: the homepage's
 * Decision Clarity Session section, not straight to the form (PPS Admin, 2026-11-06). The topic
 * rides along, so the section's "Book a Decision Clarity Session" button can prefill the form with it.
 */
export function clarityCallSectionHref(topic?: ClarityCallTopic): string {
  return `/${topic ? `?clarity=${topic}` : ""}#${CLARITY_CALL_SECTION_ID}`;
}

/** Reads the topic a Decision Clarity Session link carried, ignoring anything that isn't a known topic. */
export function clarityCallTopicFrom(value: string | null): ClarityCallTopic | undefined {
  return value && Object.prototype.hasOwnProperty.call(CLARITY_CALL_TOPICS, value)
    ? (value as ClarityCallTopic)
    : undefined;
}

/** The contact form's section; the form opens scrolled to it (PPS Admin, 2026-11-06). */
export const CONTACT_FORM_SECTION_ID = "contact-form";

/**
 * The homepage section's "Book a Decision Clarity Session" button, until the GHL booking calendar is
 * connected (PPS-DEC-0019): the working contact form, prefilled, opened at the form. The
 * The Decision Clarity Session is its own interest, separate from the appraisal's legacy `blue-door` value.
 */
/**
 * The line the contact form opens with. A Decision Clarity Session request never names the
 * Organizational Appraisal (PPS Admin, 2026-11-25): the call stands on its own, so the
 * appraisal topic prefills a plain request. Other topics still name what they're about.
 */
export function clarityCallMessageFor(topic: string): string {
  return topic === CLARITY_CALL_TOPICS.appraisal
    ? "I'd like to start with a Decision Clarity Session."
    : `I'd like to start with a Decision Clarity Session about ${topic}.`;
}

export function clarityCallHrefFor(topic: string): string {
  return (
    "/contact?scope=Company&interest=Clarity%20Call&message=" +
    encodeURIComponent(clarityCallMessageFor(topic)) +
    `#${CONTACT_FORM_SECTION_ID}`
  );
}

export const CLARITY_CALL_CONTACT_HREF = clarityCallHrefFor(CLARITY_CALL_TOPICS.appraisal);

/**
 * The /envision-shift main button (PPS-DEC-0078 item 14): the contact form with the
 * Organizational Appraisal interest already chosen. Until the branching form (PPS-DEC-0079) is
 * built, this is the existing form's `blue-door` interest, opened at the form.
 */
export const APPRAISAL_INQUIRY_HREF = `/contact?scope=Company&interest=blue-door#${CONTACT_FORM_SECTION_ID}`;
