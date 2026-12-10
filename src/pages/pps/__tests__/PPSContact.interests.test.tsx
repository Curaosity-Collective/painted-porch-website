import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { CLARITY_CALL_CONTACT_HREF, CLARITY_CALL_TOPICS, clarityCallHrefFor, clarityCallMessageFor } from "@/config/epicShiftAppraisal";

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));
vi.mock("@/hooks/useDocumentSeo", () => ({ useDocumentSeo: () => {} }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/v3/Bits", () => ({ PageHero: () => null }));

import PPSContact from "../PPSContact";

describe("Separate Decision Clarity Session and Organizational Appraisal requests", () => {
  beforeEach(() => {
    sessionStorage.clear();
    invoke.mockReset().mockResolvedValue({ error: null });
  });

  // Session and Appraisal requests have their own intake fields and no authority question
  // (PPS-DEC-0071, -0079, amended 2026-12-10).
  async function submit(url: string) {
    const { container } = render(<MemoryRouter initialEntries={[url]}><PPSContact /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText("Marcus"), { target: { value: "Test" } });
    fireEvent.change(screen.getByPlaceholderText("Aurelius"), { target: { value: "Request" } });
    fireEvent.change(screen.getByPlaceholderText("marcus@romanempire.gov"), { target: { value: "request@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("Initech"), { target: { value: "Test Organization" } });
    expect(container.querySelector('select[name="budget-authority"]')).toBeNull();
    const fill = (id: string, value: string) => {
      const el = container.querySelector(`#${id}`);
      if (el) fireEvent.change(el, { target: { value } });
    };
    fill("sessionDecision", "Whether to restructure the sales team");
    fill("sessionStage", "weighing");
    fill("revenueBand", "$40M–$150M");
    fill("staffBand", "75–500");
    fill("appraisalDecision", "A merger of two divisions");
    fill("appraisalStage", "decided-not-started");
    fill("appraisalDriver", "A change or transformation");
    fill("appraisalWho", "The leadership team");
    const form = container.querySelector("form");
    if (!form) throw new Error("Contact form missing");
    fireEvent.submit(form);
    await waitFor(() => expect(invoke).toHaveBeenCalledOnce());
  }

  it("a Decision Clarity Session link submits only the Decision Clarity Session interest", async () => {
    await submit(CLARITY_CALL_CONTACT_HREF);
    expect(invoke).toHaveBeenCalledWith("submit-ghl-lead", expect.objectContaining({
      body: expect.objectContaining({ interests: ["Clarity Call"] }),
    }));
  });

  it("an Organizational Appraisal request submits only the existing appraisal interest", async () => {
    await submit("/contact?scope=Company&interest=blue-door");
    expect(invoke).toHaveBeenCalledWith("submit-ghl-lead", expect.objectContaining({
      body: expect.objectContaining({ interests: ["blue-door"] }),
    }));
  });

  // PPS Admin (2026-11-25): the prefilled Decision Clarity Session line must not reference the appraisal.
  it("prefills the Decision Clarity Session message without naming the Organizational Appraisal", () => {
    render(<MemoryRouter initialEntries={[CLARITY_CALL_CONTACT_HREF]}><PPSContact /></MemoryRouter>);
    const details = screen.getByPlaceholderText(/Tell us what's on your mind/) as HTMLTextAreaElement;
    expect(details.value).toContain("Decision Clarity Session");
    expect(details.value.toLowerCase()).not.toContain("appraisal");
  });

  it.each(Object.entries(CLARITY_CALL_TOPICS))(
    "the %s Decision Clarity Session message never names the appraisal",
    (_topic, label) => {
      const message = clarityCallMessageFor(label);
      expect(message.toLowerCase()).not.toContain("appraisal");
      expect(decodeURIComponent(clarityCallHrefFor(label))).toContain(message);
    },
  );

  it("keeps naming the offering for Decision Clarity Sessions that start from one", () => {
    expect(clarityCallMessageFor(CLARITY_CALL_TOPICS.architect)).toContain("Architect ShIFt");
    expect(clarityCallMessageFor(CLARITY_CALL_TOPICS.embody)).toContain("Embody ShIFt");
    expect(clarityCallMessageFor(CLARITY_CALL_TOPICS.path)).toContain("P.A.T.H.");
  });
});