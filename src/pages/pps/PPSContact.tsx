import { useState, useMemo, useEffect } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useDocumentSeo } from "@/hooks/useDocumentSeo";
import { format } from "date-fns";
import { CalendarIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { PageHero } from "@/components/v3/Bits";
import { ShIFt } from "@/components/v3/ShIFt";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import contactHero from "@/assets/heroes/contact-hero.jpg";
import { loadQuizContactPrefill, clearQuizContactPrefill, formatQuizBlock, type QuizContactPrefill } from "@/components/pps/quiz/quizContactPrefill";
import { X } from "lucide-react";
import { CONTACT_FORM_SECTION_ID, EPIC_SHIFT_APPRAISAL } from "@/config/epicShiftAppraisal";

const allInterestOptions = [
  { value: "assessments", label: "Assessments" },
  { value: "self-paced", label: "Self-Paced Learning" },
  { value: "leadership-lab", label: "Leadership Lab" },
  { value: "Clarity Call", label: "Decision Clarity Session" },
  { value: "blue-door", label: "Envision ShIFt Organizational Appraisal" },
  { value: "workshops", label: "Team Workshops" },
  { value: "strategic-partnership", label: "Strategic Partnership" },
  { value: "organizational-advisory", label: "Organizational Advisory" },
  { value: "1on1-advisory", label: "1:1 Coaching" },
  { value: "speaking", label: "Speaking (Event, Keynote, Podcast, Other)" },
  { value: "general", label: "General Inquiry/Other" },
];

// Options hidden when "Yourself" is selected in scope
const hiddenForYourself = new Set([
  "workshops",
  "Clarity Call",
  "blue-door",
  "strategic-partnership",
  "organizational-advisory",
]);

// Choices with their own intake fields (PPS-DEC-0079 items 4–5).
const INTAKE_INTERESTS = new Set(["Clarity Call", "blue-door"]);

const DECISION_STAGES = [
  { value: "weighing", label: "Still weighing it" },
  { value: "decided-not-started", label: "Decided, not started" },
  { value: "under-way", label: "Already under way" },
];
// The Find Your Next ShIFt guide's options (ORG_PQ2, Q4_DECISION_MAKER), shortened.
const SHIFT_DRIVERS = [
  "Team dynamics",
  "A change or transformation",
  "Leadership capability",
  "A strategic inflection point",
];
const SHIFT_DRIVERS_WHO = [
  "Just me, exploring",
  "Me and one or two others",
  "The leadership team",
  "An executive or board mandate",
];
const REVENUE_BANDS = ["Under $40M", "$40M–$150M", "Over $150M"];
const STAFF_BANDS = ["Under 75", "75–500", "Over 500"];
const stageLabel = (v: string) => DECISION_STAGES.find((s) => s.value === v)?.label ?? v;

// Interests that trigger the budget range question
const budgetTriggerInterests = new Set([
  "workshops",
  "speaking",
  "organizational-advisory",
  "1on1-advisory",
]);

const scopeOptions = [
  { value: "Yourself", label: "Myself" },
  { value: "Team / Department", label: "Team / Department" },
  { value: "Company", label: "Company" },
  { value: "Someone Else", label: "Someone Else" },
];

const budgetRangeOptions = [
  { value: "less-than-1000", label: "Less than $1,000" },
  { value: "1000-4999", label: "$1,000 – $4,999" },
  { value: "5000-7999", label: "$5,000 – $7,999" },
  { value: "8000-14999", label: "$8,000 – $14,999" },
  { value: "15000-plus", label: "$15,000+" },
];

export default function PPSContact() {
  useDocumentSeo({
    title: "Contact Painted Porch Strategies | Start the Conversation",
    description: "Tell us about your shIFt. We partner with leaders, teams, and organizations ready to architect change that lasts. Start the conversation here.",
    ogImage: contactHero,
  });
  const { toast } = useToast();
  const [searchParams] = useSearchParams();
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [inquiryFor, setInquiryFor] = useState<string[]>([]);
  const [interests, setInterests] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [budgetAuthority, setBudgetAuthority] = useState("");
  const [budgetRange, setBudgetRange] = useState("");
  const [timeline, setTimeline] = useState("");
  const [specificDate, setSpecificDate] = useState<Date>();
  const [newsletter, setNewsletter] = useState(false);
  // Interim intake fields (PPS-DEC-0079 items 4–5; PPS Admin, 2026-12-10: "Yes") until the branching
  // form is built. Answers travel in the message, so GHL, the team notice and the receipt carry them.
  const [sessionBigQuestion, setSessionBigQuestion] = useState("");
  const [sessionDriver, setSessionDriver] = useState("");
  const [sessionDecision, setSessionDecision] = useState("");
  const [sessionStage, setSessionStage] = useState("");
  const [sessionWho, setSessionWho] = useState("");
  const [sessionWorthwhile, setSessionWorthwhile] = useState("");
  const [revenueBand, setRevenueBand] = useState("");
  const [staffBand, setStaffBand] = useState("");
  const [appraisalDecision, setAppraisalDecision] = useState("");
  const [appraisalStage, setAppraisalStage] = useState("");
  const [appraisalDriver, setAppraisalDriver] = useState("");
  const [appraisalWho, setAppraisalWho] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, boolean>>({});
  const [quizPrefill, setQuizPrefill] = useState<QuizContactPrefill | null>(null);
  const [includeQuiz, setIncludeQuiz] = useState(false);
  // One ID per submission, kept across retries so a second click after an error can't open a
  // second opportunity (submit-ghl-lead checks it; PPS Admin, 2026-12-09).
  const [submissionId] = useState(() => crypto.randomUUID());

  // Pre-populate from URL query params (e.g. ?scope=Yourself&interest=leadership-lab&message=...)
  // Quiz context (scope/interests) is also pulled from sessionStorage when the
  // user navigated through a recommended workshop / Blue Door page first. The
  // quiz responses + recommendations are NEVER auto-prefilled into the message
  // — the user opts in via a checkbox below the textarea.
  useEffect(() => {
    const urlScope = searchParams.get("scope");
    const urlInterest = searchParams.get("interest");
    const urlMsg = searchParams.get("message");

    const fromQuiz = loadQuizContactPrefill();

    const scope = urlScope ?? fromQuiz?.scope ?? null;
    const interest = urlInterest ?? fromQuiz?.interest ?? null;

    if (scope) {
      const scopes = scope.split(",").filter((s) =>
        scopeOptions.some((o) => o.value === s)
      );
      if (scopes.length > 0) setInquiryFor(scopes);
    }
    if (interest) {
      const interests = interest.split(",").filter((i) =>
        allInterestOptions.some((o) => o.value === i)
      );
      if (interests.length > 0) setInterests(interests);
    }
    // Only honor a URL `message` param when it's NOT the quiz auto-bundle —
    // i.e., when there's no quiz prefill in session. This preserves legacy
    // deep links while keeping the message empty when it comes from the quiz.
    if (urlMsg && !fromQuiz) setMessage(urlMsg);
    if (fromQuiz) setQuizPrefill(fromQuiz);
  }, []);

  const removeQuizPrefill = () => {
    clearQuizContactPrefill();
    setQuizPrefill(null);
    setIncludeQuiz(false);
  };

  const quizBlockText = useMemo(
    () => (quizPrefill ? formatQuizBlock(quizPrefill) : ""),
    [quizPrefill],
  );

  const hasScope = inquiryFor.length > 0;
  const isIndividualOnly = inquiryFor.length > 0 && inquiryFor.every((v) => v === "Yourself" || v === "Someone Else");

  // Progressive: show Organization only if scope includes Team/Department or Company
  const showOrganization = hasScope && !isIndividualOnly;

  // Progressive: show interests only after scope is selected
  const showInterests = hasScope;

  const visibleInterestOptions = useMemo(() => {
    if (isIndividualOnly) {
      return allInterestOptions.filter((o) => !hiddenForYourself.has(o.value));
    }
    return allInterestOptions;
  }, [isIndividualOnly]);

  const hasInterests = interests.length > 0;

  // Progressive: budget fields only after interests selected
  const isStrategicPartnershipOnly = interests.length === 1 && interests[0] === "strategic-partnership";
  // Intake-style choices (PPS-DEC-0079): no authority question for the session or the Appraisal
  // (PPS-DEC-0071, -0079, amended 2026-12-10); it stays for other organization inquiries.
  const showSessionIntake = interests.includes("Clarity Call");
  const showAppraisalIntake = interests.includes("blue-door");
  const hasNonIntakeInterest = interests.some((i) => !INTAKE_INTERESTS.has(i));
  const showBudgetAuthority = hasInterests && !isIndividualOnly && !isStrategicPartnershipOnly && hasNonIntakeInterest;
  const showBudgetRange = hasInterests && !isStrategicPartnershipOnly && interests.some((i) => budgetTriggerInterests.has(i));

  // Progressive: message/submit only after interests selected
  const showMessageAndSubmit = hasInterests;

  const toggleInterest = (value: string) => {
    setInterests((prev) =>
      prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value]
    );
  };

  // When scope changes, clean up any now-hidden interests
  const toggleScope = (value: string) => {
    setInquiryFor((prev) => {
      const next = prev.includes(value)
        ? prev.filter((v) => v !== value)
        : [...prev, value];

      // If switching to individual-only (Yourself/Someone Else), remove hidden interests
      const nextIsIndividualOnly = next.length > 0 && next.every((v) => v === "Yourself" || v === "Someone Else");
      if (nextIsIndividualOnly) {
        setInterests((cur) => cur.filter((i) => !hiddenForYourself.has(i)));
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const errors: Record<string, boolean> = {};

    // Always-required fields
    if (!firstName.trim()) errors.firstName = true;
    if (!lastName.trim()) errors.lastName = true;
    if (!email.trim()) errors.email = true;
    if (!inquiryFor.length) errors.inquiryFor = true;
    if (!interests.length) errors.interests = true;
    // The intake fields carry the substance for the session and the Appraisal, so the message is optional there.
    if (!message.trim() && !showSessionIntake && !showAppraisalIntake) errors.message = true;
    if (showSessionIntake) {
      if (!sessionDecision.trim()) errors.sessionDecision = true;
      if (!sessionStage) errors.sessionStage = true;
      if (!revenueBand) errors.revenueBand = true;
      if (!staffBand) errors.staffBand = true;
    }
    if (showAppraisalIntake) {
      if (!appraisalDecision.trim()) errors.appraisalDecision = true;
      if (!appraisalStage) errors.appraisalStage = true;
      if (!appraisalDriver) errors.appraisalDriver = true;
      if (!appraisalWho) errors.appraisalWho = true;
    }

    // Conditionally-required fields, only validate if displayed
    if (showOrganization && !company.trim()) errors.company = true;
    if (showBudgetAuthority && !budgetAuthority) errors.budgetAuthority = true;
    if (showBudgetRange && !budgetRange) errors.budgetRange = true;
    if (showBudgetRange && !timeline) errors.timeline = true;
    // "I have a specific date" needs the date (PPS Admin, 2026-12-09).
    if (showBudgetRange && timeline === "specific-date" && !specificDate) errors.specificDate = true;

    setFieldErrors(errors);

    if (Object.keys(errors).length > 0) {
      toast({ title: "Please fill in all required fields", variant: "destructive" });
      return;
    }

    setSubmitting(true);
    const intakeLines: string[] = [];
    if (showSessionIntake) {
      intakeLines.push(
        "Decision Clarity Session intake:",
        `- Your one big question: ${sessionBigQuestion.trim() || "(not answered)"}`,
        `- What makes that question the biggest one: ${sessionDriver.trim() || "(not answered)"}`,
        `- The decision you're weighing or have just made: ${sessionDecision.trim()}`,
        `- Where this decision stands: ${stageLabel(sessionStage)}`,
        `- Who should be in the conversation: ${sessionWho.trim() || "(not answered)"}`,
        `- What would make the 60 minutes worthwhile: ${sessionWorthwhile.trim() || "(not answered)"}`,
        `- Annual revenue: ${revenueBand}`,
        `- Staff: ${staffBand}`,
      );
    }
    if (showAppraisalIntake) {
      if (intakeLines.length) intakeLines.push("");
      intakeLines.push(
        "Organizational Appraisal intake:",
        `- The decision or change in front of you: ${appraisalDecision.trim()}`,
        `- Where this shIFt stands: ${stageLabel(appraisalStage)}`,
        `- What's driving your current or next shIFt: ${appraisalDriver}`,
        `- Who's driving this shIFt: ${appraisalWho}`,
      );
    }
    const parts = [intakeLines.join("\n"), message.trim(), includeQuiz && quizBlockText ? quizBlockText : ""].filter(Boolean);
    const finalMessage = parts.join("\n\n");
    try {
      const { error } = await supabase.functions.invoke("submit-ghl-lead", {
        body: {
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          phone: phone.trim() || undefined,
          company: company.trim() || undefined,
          interests,
          inquiryFor,
          message: finalMessage,
          budgetAuthority: showBudgetAuthority ? budgetAuthority : undefined,
          budgetRange: showBudgetRange ? budgetRange : undefined,
          timeline: showBudgetRange ? timeline : undefined,
          specificDate: specificDate ? format(specificDate, "yyyy-MM-dd") : undefined,
          newsletter,
          tags: includeQuiz && quizPrefill ? ["contact-form", "pathfinder-quiz"] : ["contact-form"],
          source: "Painted Porch Website - Contact Form",
          submissionId,
        },
      });

      if (error) throw error;

      setSubmitted(true);
      toast({ title: "Message sent!", description: "We'll be in touch soon." });
    } catch (err) {
      console.error("Contact form error:", err);
      toast({
        title: "Something went wrong",
        description: "Please try again, or email us at explore@onthepaintedporch.com.",
        variant: "destructive",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      {/* Hero */}
      <PageHero
        kicker="Get In Touch"
        title="Let's Start a Conversation"
        intro="Whether you're exploring what's possible or ready to move forward, tell us what you're working toward. We'll find the right next step together."
        action={{ label: "Drop Us a Line", to: `#${CONTACT_FORM_SECTION_ID}` }}
        // Contact's own photo, colourful porch chairs waiting for a conversation (PPS Admin, 2026-11-07).
        image={contactHero}
        imageAlt="Adirondack chairs painted teal, raspberry and lime on a porch in warm evening light"
        ghost="C"
      />

      {/* Contact Form. Decision Clarity Session links open the page here (PPS Admin, 2026-11-06). */}
      <section id={CONTACT_FORM_SECTION_ID} className="scroll-mt-20 py-16 md:py-24 bg-white">
        <div className="container max-w-7xl mx-auto px-6">
          <div className="max-w-2xl mx-auto">
            <div className="text-center mb-8">
              <h2 className="text-3xl md:text-4xl font-bold text-navy mb-3">
                Drop Us a Line
              </h2>
              <p className="text-body text-muted-foreground">
                Choose a Decision Clarity Session, an Envision <ShIFt /> Organizational Appraisal, or another interest below, and we'll start a conversation on the porch.
              </p>
            </div>

            {submitted ? (
              <div className="bg-lime/10 border border-lime/30 rounded-xl p-12 text-center">
                <h3 className="text-xl md:text-2xl font-bold text-navy mb-3">Thank You!</h3>
                <p className="text-body text-foreground mb-2">
                  {showAppraisalIntake
                    ? "We'll review your inquiry and email you within 24–48 business hours to set a 15-minute call to confirm scope and next steps."
                    : showSessionIntake
                      ? "We'll email you within 24–48 business hours with next steps for your Decision Clarity Session."
                      : "Your message has been received. We'll review it and get back to you soon."}
                </p>
                <p className="text-body -sm text-muted-foreground">
                  {/* /partner only forwards here; the link names where it goes (PPS Admin, 2026-11-09). */}
                  In the meantime, explore{" "}
                  <Link to="/the-path" className="text-primary underline">
                    The P.A.T.H. to Epic <ShIFt />
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <div className="bg-muted p-8 rounded">
                {quizPrefill && (
                  <div className="mb-6 flex items-start gap-3 rounded-lg border border-teal/30 bg-teal/5 p-4">
                    <div className="flex-1 text-sm text-navy">
                      <p className="text-body font-semibold">We saved your Find Your Next ShIFt results</p>
                      <p className="text-body text-foreground/80 mt-1">
                        Result: <span className="font-medium">{quizPrefill.resultHeadline}</span>. We won't include it unless you check the box below the message field.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={removeQuizPrefill}
                      className="flex-shrink-0 rounded-md p-2 text-foreground/60 hover:bg-teal/10 hover:text-navy focus:outline-none focus:ring-2 focus:ring-teal"
                      aria-label="Discard your saved results"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                )}
                <form className="space-y-6" onSubmit={handleSubmit} noValidate>
                  {/* Name */}
                  <div className="grid md:grid-cols-2 gap-6">
                    <div>
                      <label className="block text-sm font-medium text-navy mb-2">
                        First Name <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="text"
                        className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.firstName ? "border-destructive" : "border-border")}
                        placeholder="Marcus"
                        value={firstName}
                        onChange={(e) => { setFirstName(e.target.value); setFieldErrors(prev => ({ ...prev, firstName: false })); }}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-navy mb-2">
                        Last Name <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="text"
                        className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.lastName ? "border-destructive" : "border-border")}
                        placeholder="Aurelius"
                        value={lastName}
                        onChange={(e) => { setLastName(e.target.value); setFieldErrors(prev => ({ ...prev, lastName: false })); }}
                      />
                    </div>
                  </div>

                  {/* Email */}
                  <div>
                    <label className="block text-sm font-medium text-navy mb-2">
                      Email Address <span className="text-destructive">*</span>
                    </label>
                    <input
                      type="email"
                        className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.email ? "border-destructive" : "border-border")}
                        placeholder="marcus@romanempire.gov"
                        value={email}
                        onChange={(e) => { setEmail(e.target.value); setFieldErrors(prev => ({ ...prev, email: false })); }}
                      />
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="block text-sm font-medium text-navy mb-2">
                      Phone Number
                    </label>
                    <input
                      type="tel"
                      className="w-full px-4 py-3 rounded border border-border focus:outline-none focus:ring-2 focus:ring-primary"
                      placeholder="(555) 867-5309"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>

                  {/* Who is this for? (moved up, right after phone) */}
                  <div>
                    <label className="block text-sm font-medium text-navy mb-2">
                      Who is this for? <span className="text-destructive">*</span>{" "}
                      <span className="text-muted-foreground font-normal">(select all that apply)</span>
                    </label>
                    <div className="flex flex-wrap gap-3">
                      {scopeOptions.map((option) => (
                        <label key={option.value} className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={inquiryFor.includes(option.value)}
                            onChange={() => { toggleScope(option.value); setFieldErrors(prev => ({ ...prev, inquiryFor: false })); }}
                            className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                          />
                          <span className="text-sm text-foreground">{option.label}</span>
                        </label>
                      ))}
                    </div>
                    {fieldErrors.inquiryFor && <p className="text-body text-destructive mt-1">Please select at least one option</p>}
                  </div>

                  {/* Organization (hidden for Yourself-only) */}
                  {showOrganization && (
                    <div>
                      <label className="block text-sm font-medium text-navy mb-2">
                        Organization <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="text"
                        className={`w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary ${fieldErrors.company ? "border-destructive" : "border-border"}`}
                        placeholder="Initech"
                        value={company}
                        onChange={(e) => { setCompany(e.target.value); setFieldErrors((prev) => ({ ...prev, company: false })); }}
                      />
                    </div>
                  )}

                  {/* What are you curious about? (shown after scope selected) */}
                  {showInterests && (
                    <div>
                      <label className="block text-sm font-medium text-navy mb-2">
                        What are you curious about? <span className="text-destructive">*</span>{" "}
                        <span className="text-muted-foreground font-normal">(select all that apply)</span>
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {visibleInterestOptions.map((option) => (
                          <label key={option.value} className="flex items-center gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={interests.includes(option.value)}
                            onChange={() => { toggleInterest(option.value); setFieldErrors(prev => ({ ...prev, interests: false })); }}
                            className="w-4 h-4 rounded border-border text-primary focus:ring-primary"
                          />
                          <span className="text-sm text-foreground">{option.label}</span>
                        </label>
                      ))}
                    </div>
                    {fieldErrors.interests && <p className="text-body text-destructive mt-1">Please select at least one interest</p>}
                  </div>
                  )}

                  {/* Decision Clarity Session intake (intake form A; PPS-DEC-0071, -0079 item 4) */}
                  {showSessionIntake && (
                    <fieldset className="space-y-5 rounded-lg border border-border p-5">
                      <legend className="px-1 text-base font-semibold text-navy">Your Decision Clarity Session</legend>
                      <p className="text-sm text-foreground/80">$1,100 · a paid 60-minute working session with Amy, including your Decision Clarity Brief.</p>
                      <div>
                        <label htmlFor="sessionBigQuestion" className="block text-sm font-medium text-navy mb-2">
                          What's your one big question, the one that keeps you up at 3 AM?
                        </label>
                        <textarea
                          id="sessionBigQuestion"
                          rows={2}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionBigQuestion ? "border-destructive" : "border-border")}
                          value={sessionBigQuestion}
                          onChange={(e) => { setSessionBigQuestion(e.target.value); setFieldErrors(prev => ({ ...prev, sessionBigQuestion: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="sessionDriver" className="block text-sm font-medium text-navy mb-2">
                          What makes that question the biggest one for you?
                        </label>
                        <textarea
                          id="sessionDriver"
                          rows={2}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionDriver ? "border-destructive" : "border-border")}
                          value={sessionDriver}
                          onChange={(e) => { setSessionDriver(e.target.value); setFieldErrors(prev => ({ ...prev, sessionDriver: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="sessionDecision" className="block text-sm font-medium text-navy mb-2">
                          What decision are you weighing, or have you just made? <span className="text-destructive">*</span>
                        </label>
                        <textarea
                          id="sessionDecision"
                          rows={2}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionDecision ? "border-destructive" : "border-border")}
                          value={sessionDecision}
                          onChange={(e) => { setSessionDecision(e.target.value); setFieldErrors(prev => ({ ...prev, sessionDecision: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="sessionStage" className="block text-sm font-medium text-navy mb-2">
                          Where does this decision stand? <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="sessionStage"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionStage ? "border-destructive" : "border-border")}
                          value={sessionStage}
                          onChange={(e) => { setSessionStage(e.target.value); setFieldErrors(prev => ({ ...prev, sessionStage: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {DECISION_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="sessionWho" className="block text-sm font-medium text-navy mb-2">
                          Who should be in the conversation?
                        </label>
                        <textarea
                          id="sessionWho"
                          rows={1}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionWho ? "border-destructive" : "border-border")}
                          value={sessionWho}
                          onChange={(e) => { setSessionWho(e.target.value); setFieldErrors(prev => ({ ...prev, sessionWho: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="sessionWorthwhile" className="block text-sm font-medium text-navy mb-2">
                          What would make the 60 minutes worthwhile for you?
                        </label>
                        <textarea
                          id="sessionWorthwhile"
                          rows={2}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.sessionWorthwhile ? "border-destructive" : "border-border")}
                          value={sessionWorthwhile}
                          onChange={(e) => { setSessionWorthwhile(e.target.value); setFieldErrors(prev => ({ ...prev, sessionWorthwhile: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="revenueBand" className="block text-sm font-medium text-navy mb-2">
                          Your organization's annual revenue <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="revenueBand"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.revenueBand ? "border-destructive" : "border-border")}
                          value={revenueBand}
                          onChange={(e) => { setRevenueBand(e.target.value); setFieldErrors(prev => ({ ...prev, revenueBand: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {REVENUE_BANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="staffBand" className="block text-sm font-medium text-navy mb-2">
                          Your organization's number of staff <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="staffBand"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.staffBand ? "border-destructive" : "border-border")}
                          value={staffBand}
                          onChange={(e) => { setStaffBand(e.target.value); setFieldErrors(prev => ({ ...prev, staffBand: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {STAFF_BANDS.map((b) => <option key={b} value={b}>{b}</option>)}
                        </select>
                      </div>
                    </fieldset>
                  )}

                  {/* Organizational Appraisal intake (PPS-DEC-0079 item 5, amended 2026-12-10): no authority or budget question */}
                  {showAppraisalIntake && (
                    <fieldset className="space-y-5 rounded-lg border border-border p-5">
                      <legend className="px-1 text-base font-semibold text-navy">Your Envision <ShIFt /> Organizational Appraisal</legend>
                      <p className="text-sm text-foreground/80">
                        Introductory {EPIC_SHIFT_APPRAISAL.tiers.introductory.priceDisplay}: six interviews on a defined question. Full {EPIC_SHIFT_APPRAISAL.tiers.full.priceDisplay}: 8–12 cross-functional interviews.
                      </p>
                      <div>
                        <label htmlFor="appraisalDecision" className="block text-sm font-medium text-navy mb-2">
                          What decision or change is in front of you? <span className="text-destructive">*</span>
                        </label>
                        <textarea
                          id="appraisalDecision"
                          rows={2}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.appraisalDecision ? "border-destructive" : "border-border")}
                          value={appraisalDecision}
                          onChange={(e) => { setAppraisalDecision(e.target.value); setFieldErrors(prev => ({ ...prev, appraisalDecision: false })); }}
                        />
                      </div>
                      <div>
                        <label htmlFor="appraisalStage" className="block text-sm font-medium text-navy mb-2">
                          Where does this <ShIFt lowercase /> stand? <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="appraisalStage"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.appraisalStage ? "border-destructive" : "border-border")}
                          value={appraisalStage}
                          onChange={(e) => { setAppraisalStage(e.target.value); setFieldErrors(prev => ({ ...prev, appraisalStage: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {DECISION_STAGES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="appraisalDriver" className="block text-sm font-medium text-navy mb-2">
                          What's driving your current or next <ShIFt lowercase />? <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="appraisalDriver"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.appraisalDriver ? "border-destructive" : "border-border")}
                          value={appraisalDriver}
                          onChange={(e) => { setAppraisalDriver(e.target.value); setFieldErrors(prev => ({ ...prev, appraisalDriver: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {SHIFT_DRIVERS.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="appraisalWho" className="block text-sm font-medium text-navy mb-2">
                          Who's driving this <ShIFt lowercase />? <span className="text-destructive">*</span>
                        </label>
                        <select
                          id="appraisalWho"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.appraisalWho ? "border-destructive" : "border-border")}
                          value={appraisalWho}
                          onChange={(e) => { setAppraisalWho(e.target.value); setFieldErrors(prev => ({ ...prev, appraisalWho: false })); }}
                        >
                          <option value="" disabled>Select one</option>
                          {SHIFT_DRIVERS_WHO.map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </div>
                    </fieldset>
                  )}

                  {/* Budgetary authority */}
                  {showBudgetAuthority && (
                    <div>
                      <label className="block text-sm font-medium text-navy mb-2">
                        Do you have budgetary/purchasing authority? <span className="text-destructive">*</span>
                      </label>
                      <select
                        name="budget-authority"
                        className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.budgetAuthority ? "border-destructive" : "border-border")}
                        value={budgetAuthority}
                        onChange={(e) => { setBudgetAuthority(e.target.value); setFieldErrors(prev => ({ ...prev, budgetAuthority: false })); }}
                      >
                        <option value="" disabled>Select one</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                  )}

                  {/* Budget range */}
                  {showBudgetRange && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-navy mb-2">
                          What's your budget? <span className="text-destructive">*</span>
                        </label>
                        <p className="text-body text-muted-foreground mb-2">
                          Not sure yet? Pick your best estimate. Workshops start at $6,400; speaking and 1:1 coaching start at $5,900; advisory starts at $5,000.
                        </p>
                        <select
                          name="budget-range"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.budgetRange ? "border-destructive" : "border-border")}
                          value={budgetRange}
                          onChange={(e) => { setBudgetRange(e.target.value); setFieldErrors(prev => ({ ...prev, budgetRange: false })); }}
                        >
                          <option value="" disabled>Select a range</option>
                          {budgetRangeOptions.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-navy mb-2">
                          What's your timeframe? <span className="text-destructive">*</span>
                        </label>
                        <select
                          name="timeline"
                          className={cn("w-full px-4 py-3 rounded border bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.timeline ? "border-destructive" : "border-border")}
                          value={timeline}
                          onChange={(e) => {
                            setTimeline(e.target.value);
                            setFieldErrors(prev => ({ ...prev, timeline: false }));
                            if (e.target.value !== "specific-date") { setSpecificDate(undefined); setFieldErrors(prev => ({ ...prev, specificDate: false })); }
                          }}
                        >
                          <option value="" disabled>Select a timeframe</option>
                          <option value="specific-date">I have a specific date</option>
                          <option value="within-30">Within 30 Days</option>
                          <option value="31-90">Next 31–90 Days</option>
                          <option value="3-6-months">In 3–6 Months</option>
                          <option value="6-plus-months">Greater than 6 Months</option>
                          <option value="unknown">I don't know yet</option>
                        </select>

                        {timeline === "specific-date" && (
                          <div className="mt-3">
                            <Popover>
                              <PopoverTrigger asChild>
                                <button
                                  type="button"
                                  aria-invalid={fieldErrors.specificDate || undefined}
                                  aria-describedby={fieldErrors.specificDate ? "specific-date-error" : undefined}
                                  className={cn(
                                    "w-full flex items-center gap-2 px-4 py-3 rounded border bg-background text-left focus:outline-none focus:ring-2 focus:ring-primary",
                                    fieldErrors.specificDate ? "border-destructive" : "border-border",
                                    !specificDate && "text-muted-foreground"
                                  )}
                                >
                                  <CalendarIcon className="h-4 w-4 opacity-50" />
                                  {specificDate ? format(specificDate, "PPP") : "Pick a date"}
                                </button>
                              </PopoverTrigger>
                              <PopoverContent className="w-auto p-0" align="start">
                                <Calendar
                                  mode="single"
                                  selected={specificDate}
                                  onSelect={(date) => { setSpecificDate(date); setFieldErrors(prev => ({ ...prev, specificDate: false })); }}
                                  disabled={(date) => date < new Date()}
                                  initialFocus
                                  className={cn("p-3 pointer-events-auto")}
                                />
                              </PopoverContent>
                            </Popover>
                            {fieldErrors.specificDate && <p id="specific-date-error" className="text-body text-destructive mt-1">Please pick your date</p>}
                          </div>
                        )}
                      </div>
                    </>
                  )}

                  {/* Message, Newsletter, Submit, shown after interests selected */}
                  {showMessageAndSubmit && (
                    <>
                      <div>
                        <label className="block text-sm font-medium text-navy mb-2">
                          {showSessionIntake || showAppraisalIntake ? "Anything else you'd like us to know?" : "Give us the details"}{" "}
                          {!(showSessionIntake || showAppraisalIntake) && <span className="text-destructive">*</span>}
                        </label>
                        <textarea
                          rows={5}
                          className={cn("w-full px-4 py-3 rounded border focus:outline-none focus:ring-2 focus:ring-primary", fieldErrors.message ? "border-destructive" : "border-border")}
                          placeholder="Tell us what's on your mind, the questions you have, or whatever else will help color in the conversation..."
                          value={message}
                          onChange={(e) => { setMessage(e.target.value); setFieldErrors(prev => ({ ...prev, message: false })); }}
                        />
                        {quizPrefill && (
                          <div className="mt-3 rounded-lg border border-teal/30 bg-white p-3">
                            <label className="flex items-start gap-2 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={includeQuiz}
                                onChange={(e) => setIncludeQuiz(e.target.checked)}
                                className="w-4 h-4 rounded border-border text-primary focus:ring-primary mt-0.5"
                              />
                              <span className="text-sm text-foreground">
                                <span className="font-medium text-navy">Include my Find Your Next ShIFt answers and recommendations</span>
                                <span className="block text-xs text-muted-foreground mt-1">
                                  Adds your Find Your Next ShIFt answers and recommended next steps to your message so we have full context.
                                </span>
                              </span>
                            </label>
                            {includeQuiz && (
                              <pre className="mt-3 max-h-48 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-3 text-xs text-foreground/80 font-montserrat">
{quizBlockText}
                              </pre>
                            )}
                          </div>
                        )}
                      </div>


                      <div>
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newsletter}
                            onChange={(e) => setNewsletter(e.target.checked)}
                            className="w-4 h-4 rounded border-border text-primary focus:ring-primary mt-0.5"
                          />
                          <span className="text-sm text-foreground">
                            Subscribe to stay up to date on Porch insights & happenings.
                            <span className="block text-xs text-muted-foreground mt-1">We won't spam you. Unsubscribe at any time.</span>
                          </span>
                        </label>
                      </div>

                      <Button
                        type="submit"
                        disabled={submitting}
                        className="w-full bg-primary border-2 border-primary text-white hover:bg-transparent hover:text-primary text-lg py-5 transition-colors"
                      >
                        {submitting ? "Sending..." : "Send Message"}
                      </Button>
                    </>
                  )}

                </form>
              </div>
            )}
          </div>

          <div className="max-w-3xl mx-auto mt-6">
            <div className="p-6 bg-lime/10 border border-lime/30 rounded">
              <p className="text-body text-lime font-semibold mb-2">Our Partnership Promise</p>
              <p className="text-body -sm text-foreground">
                We only enter partnerships where we believe meaningful progress is possible, together. If we're not the right fit, we'll tell you that, too, and connect you with the right partner for your stage.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
