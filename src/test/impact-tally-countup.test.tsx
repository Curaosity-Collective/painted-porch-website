import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import StatCounter from "@/components/v3/StatCounter";

// PPS Admin, 2026-12-09: "I'd like to make the numbers displayed here to be an
// animated/counting up tally" (The Running Tally on /about/impact).

const state = vi.hoisted(() => ({ reducedMotion: false }));

// jsdom has no IntersectionObserver, no matchMedia and no requestAnimationFrame,
// so the counter's own triggers are supplied here.
class StubObserver {
  cb: (entries: { isIntersecting: boolean }[]) => void;
  constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
    this.cb = cb;
  }
  observe() {
    this.cb([{ isIntersecting: true }]);
  }
  unobserve() {}
  disconnect() {}
}

beforeEach(() => {
  vi.stubGlobal("IntersectionObserver", StubObserver);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: state.reducedMotion,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
  vi.stubGlobal("requestAnimationFrame", (cb: (t: number) => void) =>
    setTimeout(() => cb(performance.now()), 16)
  );
  vi.stubGlobal("cancelAnimationFrame", (id: number) => clearTimeout(id));
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  state.reducedMotion = false;
});

const animated = () => screen.getByTestId("stat-animated");
const final = () => screen.getByTestId("stat-final");

describe("The Running Tally figures", () => {
  it("counts up to the finished figure once the section is in view", async () => {
    render(<StatCounter end={31749} prefix="$" duration={80} />);
    expect(animated().textContent).toBe("$0");
    await waitFor(() => expect(animated().textContent).toBe("$31,749"));
  });

  it("keeps the finished figure in the page for screen readers while it counts", () => {
    render(<StatCounter end={31749} prefix="$" duration={800} />);
    expect(final().textContent).toBe("$31,749");
    expect(animated().getAttribute("aria-hidden")).toBe("true");
  });

  it("shows a visitor who asks for no motion the finished figure at once", () => {
    state.reducedMotion = true;
    render(<StatCounter end={31749} prefix="$" duration={800} />);
    expect(animated().textContent).toBe("$31,749");
  });

  it("keeps the percent sign on the share of every fee", async () => {
    render(<StatCounter end={5} suffix="%" duration={80} />);
    expect(final().textContent).toBe("5%");
    await waitFor(() => expect(animated().textContent).toBe("5%"));
  });

  it("keeps the plus on the years figure", async () => {
    render(<StatCounter end={20} suffix="+" duration={80} />);
    expect(final().textContent).toBe("20+");
    await waitFor(() => expect(animated().textContent).toBe("20+"));
  });

  it("keeps the thousands comma on the organizations count", async () => {
    render(<StatCounter end={1250} duration={80} />);
    await waitFor(() => expect(animated().textContent).toBe("1,250"));
  });
});
