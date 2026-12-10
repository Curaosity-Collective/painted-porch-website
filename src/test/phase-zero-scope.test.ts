import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * Phase Zero spans the first two stages of the P.A.T.H., Prepare and Align
 * (PPS Admin, 2026-11-06: "Phase zero is NOT just prepare. It's prepare and
 * align"; PPS-DEC-0027). Source-level, so copy and the SEO generator's brand
 * context can't drift back to "Phase Zero is the Prepare stage".
 */

const read = (p: string) => readFileSync(resolve(__dirname, "..", "..", p), "utf8");

const SOURCES = [
  "src/pages/pps/v3/HomeNext.tsx",
  "scripts/prerender-content.mjs",
  "src/pages/pps/resources/FAQPage.tsx",
  "src/pages/pps/PhaseZero.tsx",
  "src/pages/pps/about/OurApproach.tsx",
  "src/pages/pps/v3/PhaseZeroNext.tsx",
  "src/pages/pps/v3/ThePath.tsx",
  "supabase/functions/generate-page-seo/index.ts",
];

const PREPARE_ONLY =
  /inside Prepare|Prepare is Phase Zero|Phase Zero is the\s+(<[^>]+>)?\s*Prepare(<\/span>)?\s+stage|(within|during) the Prepare (stage|phase)/i;

describe("Phase Zero is Prepare and Align, never Prepare alone (PPS-DEC-0027)", () => {
  for (const file of SOURCES) {
    it(`${file} doesn't place Phase Zero inside Prepare`, () => {
      expect(read(file)).not.toMatch(PREPARE_ONLY);
    });
  }

  it("says so where Phase Zero's scope is described", () => {
    // The homepage no longer explains the stages (PPS Admin, 2026-12-10: the P.A.T.H. section names the three
    // ShIFts and leaves stage detail to /the-path and /phase-zero). Where it still names Phase Zero, it is
    // Prepare and Align.
    expect(read("src/pages/pps/v3/HomeNext.tsx")).toMatch(/Phase Zero: Prepare and Align/);
    // The becoming section names Phase Zero as Envision and Architect together (PPS Admin's Lovable edit,
    // 2026-12-10, dropped "spanning Prepare and Align" there; Envision is Prepare and Architect is Align).
    expect(read("src/pages/pps/v3/HomeNext.tsx")).toMatch(/Envision and Architect together are\{" "\}\s*<SmartLink to="\/phase-zero"[^>]*>\s*Phase Zero™/);
    expect(read("src/pages/pps/v3/HomeNext.tsx")).not.toMatch(/Phase Zero[^.]*\bPrepare\b(?! and Align)/);
    expect(read("src/pages/pps/resources/FAQPage.tsx")).toMatch(/It spans Prepare and Align, the first two stages of\s+our <FaqLink to="\/the-path">P\.A\.T\.H\. framework/);
    expect(read("src/pages/pps/about/OurApproach.tsx")).toMatch(/Prepare and Align are Phase Zero\./);
    expect(read("supabase/functions/generate-page-seo/index.ts")).toMatch(/Phase Zero™ \([^)]*Prepare and Align, never Prepare alone\)/);
    const phaseZero = read("src/pages/pps/PhaseZero.tsx");
    expect(phaseZero).toMatch(/Phase Zero spans the first two stages of our P\.A\.T\.H\. methodology/);
    expect(phaseZero).not.toContain('to="/about/approach#path"');
    // The combined Phase Zero page (PPS Admin, 2026-11-06) and The P.A.T.H. page.
    expect(read("src/pages/pps/v3/PhaseZeroNext.tsx")).toMatch(/Phase Zero spans the first two stages of the P\.A\.T\.H\.: Prepare/);
    expect(read("src/pages/pps/v3/ThePath.tsx")).toMatch(/Together, Prepare and Align are\{" "\}/);
    expect(read("src/pages/pps/v3/ThePath.tsx")).toMatch(/Steps 1 to 6, Prepare and Align, are\{" "\}/);
  });
});
