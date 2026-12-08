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

  async function submit(url: string) {
    const { container } = render(<MemoryRouter initialEntries={[url]}><PPSContact /></MemoryRouter>);
    fireEvent.change(screen.getByPlaceholderText("Marcus"), { target: { value: "Test" } });
    fireEvent.change(screen.getByPlaceholderText("Aurelius"), { target: { value: "Request" } });
    fireEvent.change(screen.getByPlaceholderText("marcus@romanempire.gov"), { target: { value: "request@example.com" } });
    fireEvent.change(screen.getByPlaceholderText("Initech"), { target: { value: "Test Organization" } });
    const authority = container.querySelector('select[name="budget-authority"]');
    const details = container.querySelector("textarea");
    const form = container.querySelector("form");
    if (!authority || !details || !form) throw new Error("Contact request fields missing");
    fireEvent.change(authority, { target: { value: "yes" } });
    fireEvent.change(details, { target: { value: "Please discuss this request." } });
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
    const details = document.querySelector("textarea") as HTMLTextAreaElement;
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