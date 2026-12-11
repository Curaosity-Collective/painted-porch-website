import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import Sitemap, { collectSitemapPaths } from "@/pages/pps/Sitemap";
import EasterEggForm from "@/pages/pps/EasterEggForm";
import approved from "@/config/approvedPageMetadata.json";
import { readIndexableAppPagePaths, robotsDisallowRules, loadAppPageRules } from "../../scripts/lib/public-pages.mjs";

const state = vi.hoisted(() => ({ user: null as null | { id: string }, map: {} }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: state.user, loading: false }) }));
vi.mock("@/hooks/useUserRole", () => ({ useUserRole: () => ({ isAdmin: false }) }));
vi.mock("@/hooks/usePageStatuses", () => ({ usePageStatuses: () => ({ map: state.map, loading: false }) }));
vi.mock("@/hooks/useDocumentSeo", () => ({ useDocumentSeo: vi.fn() }));
vi.mock("@/lib/lovablePreview", () => ({ isLovableEditorPreview: () => true }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

afterEach(cleanup);

function openSitemap(user: typeof state.user) {
  state.user = user;
  state.map = Object.fromEntries(collectSitemapPaths().map((path) => [path, {
    id: path, path, status: "live", category: "public", note: null, updated_at: "",
  }]));
  render(<MemoryRouter><Sitemap /></MemoryRouter>);
}

describe("Easter egg discovery stays out of public listings", () => {
  it("hides the form from signed-out page listings even when its status is live", () => {
    openSitemap(null);
    expect(screen.getByRole("link", { name: /^Home \/$/ })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Found It/ })).not.toBeInTheDocument();
  });

  it("retains the form in staff page management", () => {
    openSitemap({ id: "staff" });
    expect(screen.getByRole("link", { name: /Found It/ })).toHaveAttribute("href", "/found-it");
  });

  it("excludes the live form from generated sitemap candidates and crawl permission", () => {
    expect(readIndexableAppPagePaths()).not.toContain("/found-it");
    const rules = robotsDisallowRules(["/found-it"], [
      { path: "/found-it", status: "live", category: "public" },
    ], loadAppPageRules(), { hidden: ["/found-it"] });
    expect(rules).toContain("/found-it");
    expect(approved["/found-it"].robots).toBe("noindex, nofollow, noarchive, nosnippet");
  });

  it("sends a direct visitor back to the Terms without showing the form", () => {
    render(<MemoryRouter initialEntries={["/found-it"]}><Routes>
      <Route path="/found-it" element={<EasterEggForm />} />
      <Route path="/terms" element={<h1>Terms destination</h1>} />
    </Routes></MemoryRouter>);
    expect(screen.getByRole("heading", { name: "Terms destination" })).toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: /Which egg/ })).not.toBeInTheDocument();
  });

  it("opens the form when the reader followed the Terms link", () => {
    render(<MemoryRouter initialEntries={[{ pathname: "/found-it", state: { discoveredFromTerms: true } }]}>
      <EasterEggForm />
    </MemoryRouter>);
    expect(screen.getByRole("textbox", { name: /Which egg/ })).toBeInTheDocument();
  });
});