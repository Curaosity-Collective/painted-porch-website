/**
 * The shared link opens the guide on its own: `/?quiz=open` (or `/?quiz`) opens Find Your Next
 * shIFt as the page loads, while a plain visit to the homepage leaves it closed until someone
 * clicks (PPS Admin, 2026-12-12).
 */
import { describe, it, expect, vi, beforeEach, beforeAll } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// jsdom doesn't ship ResizeObserver, which Radix's Dialog relies on.
beforeAll(() => {
  const g = globalThis as unknown as { ResizeObserver?: unknown };
  if (typeof g.ResizeObserver === "undefined") {
    class RO { observe() {} unobserve() {} disconnect() {} }
    g.ResizeObserver = RO;
  }
});

// Mock Supabase before importing the dialog (it pulls in the client).
vi.mock("@/integrations/supabase/client", () => {
  const result = Promise.resolve({ data: [], error: null });
  const builder: any = {
    select: () => builder,
    or: () => result,
    eq: () => builder,
    in: () => builder,
    then: (...args: any[]) => result.then(...args),
  };
  return {
    supabase: {
      from: () => builder,
      functions: { invoke: async () => ({ data: null, error: null }) },
    },
  };
});

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: () => {} }),
}));

import { PathFinderQuizProvider, wantsAutoOpen } from "@/components/pps/quiz/PathFinderQuizProvider";

function tree(entry: string) {
  return (
    <MemoryRouter initialEntries={[entry]}>
      <PathFinderQuizProvider>
        <div>page body</div>
      </PathFinderQuizProvider>
    </MemoryRouter>,
  );
}

function renderAt(entry: string) {
  return render(tree(entry));
}

describe("opening the guide from a link", () => {
  beforeEach(() => cleanup());

  it("opens the guide when the link carries ?quiz=open", () => {
    renderAt("/?quiz=open");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("I'm here because I'm thinking about…")).toBeInTheDocument();
  });

  it("opens the guide when the link carries just ?quiz", () => {
    renderAt("/?quiz");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("leaves the guide closed on a plain homepage visit", () => {
    renderAt("/");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("page body")).toBeInTheDocument();
  });

  it("leaves the guide closed when the parameter names something else", () => {
    renderAt("/?quiz=closed");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("stays closed once the visitor closes the guide, even with the link still in the address", () => {
    const { rerender } = renderAt("/?quiz=open");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    // A re-render (the page updating behind the dialog) must not reopen it.
    act(() => {
      rerender(tree("/?quiz=open"));
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("wantsAutoOpen", () => {
  it("accepts only the open link values", () => {
    expect(wantsAutoOpen("open")).toBe(true);
    expect(wantsAutoOpen("")).toBe(true);
    expect(wantsAutoOpen(null)).toBe(false);
    expect(wantsAutoOpen("closed")).toBe(false);
  });
});
