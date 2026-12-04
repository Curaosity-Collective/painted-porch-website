import { describe, expect, it } from "vitest";
import { parseRequestedBranches, planRequested, planTidy } from "../../scripts/lib/branch-tidy-rules.mjs";

/**
 * Weekly branch tidy. PPS Admin, 2026-12-04: "whichever will allow automatic branch tidiness".
 * It deletes only branches fully on main and idle for a week; anything holding commits main
 * lacks goes to a person.
 */
const now = new Date("2026-12-04T12:00:00Z");
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const branch = (name: string, over: Partial<{ protected: boolean; lastCommitDate: string; aheadBy: number }> = {}) => ({
  name,
  protected: false,
  lastCommitDate: daysAgo(30),
  aheadBy: 0,
  ...over,
});

function plan(branches: ReturnType<typeof branch>[], openPrHeads: string[] = []) {
  const p = planTidy({ branches, defaultBranch: "main", openPrHeads, now });
  const where = (name: string) =>
    p.remove.some((r) => r.name === name) ? "remove" : p.review.some((r) => r.name === name) ? "review" : "keep";
  return { ...p, where };
}

describe("branch tidy rules", () => {
  it("deletes a branch fully on main and idle for a week", () => {
    expect(plan([branch("main"), branch("claude/old-work")]).where("claude/old-work")).toBe("remove");
  });

  it("never deletes main, even if it were unprotected", () => {
    expect(plan([branch("main")]).where("main")).toBe("keep");
  });

  it("keeps protected branches", () => {
    expect(plan([branch("release", { protected: true })]).where("release")).toBe("keep");
  });

  it("keeps a branch with an open pull request", () => {
    expect(plan([branch("claude/in-review")], ["claude/in-review"]).where("claude/in-review")).toBe("keep");
  });

  it("keeps a branch touched within the last 7 days", () => {
    expect(plan([branch("claude/fresh", { lastCommitDate: daysAgo(6.9) })]).where("claude/fresh")).toBe("keep");
    expect(plan([branch("claude/week-old", { lastCommitDate: daysAgo(7) })]).where("claude/week-old")).toBe("remove");
  });

  it("keeps a branch whose commit date can't be read", () => {
    expect(plan([branch("claude/odd", { lastCommitDate: "not a date" })]).where("claude/odd")).toBe("keep");
  });

  it("never deletes a branch holding commits main lacks; it goes to a person", () => {
    const p = plan([branch("lovable-sync", { aheadBy: 3 })]);
    expect(p.where("lovable-sync")).toBe("review");
    expect(p.review[0].reason).toBe("3 commit(s) not on main");
  });

  it("keeps the newest lovable-sync-* branch and deletes older ones fully on main", () => {
    const p = plan([
      branch("lovable-sync-100", { lastCommitDate: daysAgo(20) }),
      branch("lovable-sync-200", { lastCommitDate: daysAgo(10) }),
    ]);
    expect(p.where("lovable-sync-200")).toBe("keep");
    expect(p.keep.find((k) => k.name === "lovable-sync-200")?.reason).toBe("newest Lovable sync branch");
    expect(p.where("lovable-sync-100")).toBe("remove");
  });

  it("does not count the plain lovable-sync branch as the newest numbered one", () => {
    const p = plan([
      branch("lovable-sync", { lastCommitDate: daysAgo(8) }),
      branch("lovable-sync-100", { lastCommitDate: daysAgo(20) }),
    ]);
    expect(p.where("lovable-sync-100")).toBe("keep");
    expect(p.where("lovable-sync")).toBe("remove");
  });
});

describe("branches a person names in a manual run", () => {
  const branches = [
    branch("main", { protected: true }),
    branch("lovable-sync", { aheadBy: 3 }),
    branch("lovable-sync-100", { lastCommitDate: daysAgo(20), aheadBy: 27 }),
    branch("lovable-sync-200", { lastCommitDate: daysAgo(10) }),
    branch("claude/in-review"),
    branch("claude/fresh", { lastCommitDate: daysAgo(1), aheadBy: 1 }),
  ];
  const run = (requested: string[]) =>
    planRequested({ requested, branches, defaultBranch: "main", openPrHeads: ["claude/in-review"] });

  it("splits the box on spaces, commas and new lines, dropping repeats", () => {
    expect(parseRequestedBranches(" a, b\nc  a ,, ")).toEqual(["a", "b", "c"]);
    expect(parseRequestedBranches(undefined)).toEqual([]);
  });

  it("deletes named branches even when they hold commits main lacks, or are recent", () => {
    const p = run(["lovable-sync", "lovable-sync-100", "claude/fresh"]);
    expect(p.remove.map((r) => r.name)).toEqual(["lovable-sync", "lovable-sync-100", "claude/fresh"]);
    expect(p.remove[0].reason).toBe("named in a manual run; held 3 commit(s) not on main");
    expect(p.refused).toEqual([]);
  });

  it("still refuses main, open-PR branches, the newest Lovable branch and unknown names", () => {
    const p = run(["main", "claude/in-review", "lovable-sync-200", "no-such"]);
    expect(p.remove).toEqual([]);
    expect(p.refused).toEqual([
      { name: "main", reason: "default branch" },
      { name: "claude/in-review", reason: "has an open pull request" },
      { name: "lovable-sync-200", reason: "newest Lovable sync branch" },
      { name: "no-such", reason: "no such branch" },
    ]);
  });

  it("refuses a protected branch other than main", () => {
    const p = planRequested({
      requested: ["release"],
      branches: [branch("release", { protected: true })],
      defaultBranch: "main",
      openPrHeads: [],
    });
    expect(p.refused).toEqual([{ name: "release", reason: "protected" }]);
  });
});
