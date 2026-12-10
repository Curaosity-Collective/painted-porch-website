import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { MemoryRouter, Link } from "react-router-dom";
import type { ReactNode } from "react";

/**
 * The go-forward homepage (Draft at /home-next). Guards the rules PPS Admin
 * set while approving its wireframe on 2026-11-05: the IF in shIFt
 * (PPS-DEC-0022, item 6), no prices on the homepage's ShIFt cards (item 5),
 * the P.A.T.H. as four stages with three ShIFts partnering on them, offer
 * names without "Epic" (PPS-DEC-0018), and Decision Clarity Session calls to action.
 */

const openQuiz = vi.fn();

vi.mock("@/hooks/useFeaturedPosts", () => ({ useFeaturedPosts: () => ({ data: [] }) }));
vi.mock("@/hooks/useDocumentSeo", () => ({ useDocumentSeo: () => {} }));
vi.mock("@/components/pps/ClientLogoMarquee", () => ({
  __esModule: true,
  default: ({ heading }: { heading?: ReactNode }) => <div data-testid="logo-strip">{heading}</div>,
}));
vi.mock("@/components/pps/SmartLink", () => ({
  SmartLink: ({ to, children, className }: { to: string; children: ReactNode; className?: string }) => (
    <Link to={to} className={className}>
      {children}
    </Link>
  ),
}));
vi.mock("@/components/pps/quiz/PathFinderQuizProvider", () => ({
  usePathFinderQuiz: () => ({ open: openQuiz }),
}));

import HomeNext from "../HomeNext";
import { CLARITY_CALL_CONTACT_HREF, clarityCallHrefFor } from "@/config/epicShiftAppraisal";

function renderHome(url = "/") {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <HomeNext />
    </MemoryRouter>,
  );
}

function sectionByHeading(name: RegExp): HTMLElement {
  return screen.getByRole("heading", { level: 2, name }).closest("section") as HTMLElement;
}

describe("HomeNext (draft go-forward homepage)", () => {
  beforeEach(() => openQuiz.mockClear());

  it("has one H1 carrying the headline", () => {
    renderHome();
    const h1s = screen.getAllByRole("heading", { level: 1 });
    expect(h1s).toHaveLength(1);
    expect(h1s[0]).toHaveTextContent("Build an Organization That Can Do Epic ShIFt");
  });

  it("styles every IF in shIFt: bold everywhere, logo blend except on solid fills", () => {
    const { container } = renderHome();
    const ifSpans = Array.from(container.querySelectorAll("span")).filter((s) => s.textContent === "IF");
    const ifInText = (container.textContent ?? "").match(/IF/g) ?? [];
    expect(ifSpans.length).toBeGreaterThan(10);
    expect(ifSpans.length).toBe(ifInText.length);
    for (const span of ifSpans) {
      expect(span.className).toContain("font-bold");
      // A solid fill (a gold button, a filled box), not a text button on a dark band.
      const fill = span.closest("button, li");
      const onFill = Boolean(fill && /\bbg-(gold|lime-deep|raspberry|primary)\b/.test(fill.className));
      if (onFill) {
        expect(span.className).not.toMatch(/text-(raspberry|berry)/);
      } else {
        expect(span.className).toMatch(/if-blend(?:-light)?\b/);
      }
    }
  });

  // Session 1 direction "Option A", refined (PPS Admin, 2026-12-10: "Approve both"): three ShIFt columns, each
  // with its stage tag, action word and buyer question; no separate stage list or "One map" slogan.
  it("answers Who Is Your Organization Becoming with the three ShIFts and no prices", () => {
    renderHome();
    const path = sectionByHeading(/Who Is Your Organization Becoming\?/);
    expect(within(path).queryByRole("list", { name: "The four stages of change" })).toBeNull();
    expect(path.textContent).not.toMatch(/One map/);
    expect(path.textContent).toMatch(/Every organization is becoming something/);
    const shifts = within(path).getByRole("list", { name: "The three ShIFts" });
    const items = within(shifts).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(items).toHaveLength(3);
    expect(items[0]).toMatch(/Prepare[\s\S]*Envision ShIFt · Name It[\s\S]*What are we actually built to carry\?/);
    expect(items[1]).toMatch(/Align[\s\S]*Architect ShIFt · Shape It[\s\S]*can we lead and design with confidence\?/);
    expect(items[2]).toMatch(/Take Off · Habits[\s\S]*Embody ShIFt · Become It/);
    // Offer names drop "Epic" (PPS-DEC-0018); "Epic ShIFt" may still describe the work in body copy.
    expect(items.join(" ")).not.toMatch(/(Envision|Architect|Embody) Epic/);
    expect(path.textContent).not.toMatch(/\$\s?\d/);
    expect(path.textContent).not.toMatch(/Not sure where you are/);
    expect(path.textContent).toMatch(/Weighing which shIFt comes first\?/);
  });

  it("lists Other Ways Onto the Porch without prices; workshop prices live on the Workshops page", () => {
    renderHome();
    // PPS-DEC-0022 item 5; PPS Admin (2026-11-05) took the workshop price off the homepage.
    // (The Decision Clarity Session section keeps its own price, as the approved wireframe specifies.)
    const other = sectionByHeading(/Other Ways Onto the Porch/);
    expect(other.textContent).not.toMatch(/\$\s?\d/);
    expect(other.textContent).not.toMatch(/Starting at/i);
    expect(within(other).getByRole("link", { name: /Team Workshops/ })).toHaveAttribute("href", "/workshops");
  });

  it("sends the Decision Clarity Session button to the contact form and both quiz actions to the quiz", () => {
    renderHome();
    expect(screen.getByRole("link", { name: /Book a Decision Clarity Session/ })).toHaveAttribute("href", CLARITY_CALL_CONTACT_HREF);
    // The form opens at the form, not the top of the contact page (PPS Admin, 2026-11-06).
    expect(CLARITY_CALL_CONTACT_HREF).toMatch(/#contact-form$/);
    fireEvent.click(screen.getByRole("button", { name: /^Find Your Next Sh ?IF ?t$/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Want a quick read first\? Find Your Next Sh ?IF ?t$/ }));
    expect(openQuiz).toHaveBeenCalledTimes(2);
  });

  it("passes the topic a Decision Clarity Session link carried on to the form, and ignores unknown topics", () => {
    // PPS Admin (2026-11-06): Decision Clarity Session links elsewhere land on this section first.
    const { unmount } = renderHome("/?clarity=architect#clarity-call");
    expect(screen.getByRole("link", { name: /Book a Decision Clarity Session/ })).toHaveAttribute(
      "href",
      clarityCallHrefFor("Architect ShIFt"),
    );
    unmount();
    renderHome("/?clarity=anything-else");
    expect(screen.getByRole("link", { name: /Book a Decision Clarity Session/ })).toHaveAttribute("href", CLARITY_CALL_CONTACT_HREF);
  });

  it("colors the Promise boxes green, yellow, red", () => {
    renderHome();
    const boxes = screen.getAllByTestId("home-promise-box");
    expect(boxes.map((b) => b.className.match(/\bbg-(lime-deep|gold|raspberry)\b/)?.[1])).toEqual([
      "lime-deep",
      "gold",
      "raspberry",
    ]);
    // Gold carries dark text (PPS-DEC-0022).
    expect(boxes[1].className).not.toContain("text-white");
  });

  it("names the directional guide Find Your Next ShIFt and never a quiz (PPS-DEC-0026)", () => {
    const { container } = renderHome();
    expect(screen.getByRole("button", { name: /^Find Your Next Sh ?IF ?t$/ })).toBeInTheDocument();
    expect(container.textContent).toContain("A three-minute guide to where your journey begins.");
    // "Ready for Epic ShIFt?" retired; Epic ShIFt lives in the menu heading (PPS Admin, 2026-11-06).
    expect(container.textContent).not.toMatch(/Ready for Epic/);
    expect(container.textContent).not.toMatch(/\bquiz\b/i);
    expect(container.textContent).not.toContain("P.A.T.H.way Quiz");
  });

  it("keeps eyebrows a different color from their headings and drops the ™ from P.A.T.H.way", () => {
    const { container } = renderHome();
    const promise = sectionByHeading(/We Aren't Here to Tell You Yes/);
    const eyebrow = within(promise).getByText("The Painted Porch Promise");
    const heading = within(promise).getByRole("heading", { level: 2 });
    expect(eyebrow.className).toContain("text-raspberry");
    expect(heading.className).toContain("text-primary");
    expect(container.textContent).not.toContain("P.A.T.H.way™");
  });
});
