import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assessSyncCheck, pickJudgedRun } from "../../supabase/functions/github-sync-check/assess";

/**
 * The daily GitHub sync check no longer alerts when main has simply had no commits.
 * PPS Admin, 2026-12-04: "Go with your recommendation, remove the no-commits alert".
 * A failed or timed-out workflow run still alerts.
 */
describe("GitHub sync check", () => {
  it("stays healthy however long main has gone without a commit", () => {
    for (const ageHours of [1, 73, 500, 5000]) {
      const result = assessSyncCheck({ branch: "main", ageHours, workflowConclusion: "success" });
      expect(result.failed).toBe(false);
      expect(result.message).toMatch(/^Healthy\. Last commit .*h ago on main\.$/);
    }
  });

  it("stays healthy when the commit date or workflow run is unknown", () => {
    const result = assessSyncCheck({ branch: "main", ageHours: null, workflowConclusion: null });
    expect(result).toEqual({ failed: false, message: "Healthy. Last commit ?h ago on main." });
  });

  it.each(["failure", "timed_out"])("alerts when the latest workflow run concluded %s", (conclusion) => {
    expect(assessSyncCheck({ branch: "main", ageHours: 2, workflowConclusion: conclusion })).toEqual({
      failed: true,
      message: `Latest workflow concluded: ${conclusion}`,
    });
  });

  it("has no stale-commit rule left in the edge function", () => {
    const source = readFileSync(
      resolve(__dirname, "../../supabase/functions/github-sync-check/index.ts"),
      "utf8",
    );
    expect(source).toContain("assessSyncCheck(");
    expect(source).not.toMatch(/STALE_HOURS|isStale|No commits in/);
  });
});

/**
 * On 2026-12-05 the check alerted "Latest workflow concluded: failure" because the newest runs
 * were Lovable sync pull-request runs that waited for approval and never started (zero jobs),
 * closed as failure when the sync merged; every check on Lovable's commit had passed.
 */
describe("which workflow run the sync check judges", () => {
  const prGhost = (name: string) => ({ name, event: "pull_request", head_branch: "lovable-sync-1796433083", status: "completed", conclusion: "failure" });
  const pushOk = { name: "Unit tests", event: "push", head_branch: "lovable-sync-1796433083", status: "completed", conclusion: "success" };

  it("skips pull-request runs and judges the newest other run", () => {
    const runs = [prGhost("Repo guard"), prGhost("Unit tests"), pushOk];
    expect(pickJudgedRun(runs)).toBe(pushOk);
    const run = pickJudgedRun(runs);
    expect(assessSyncCheck({ branch: "main", ageHours: 13, workflowConclusion: run?.conclusion ?? null }).failed).toBe(false);
  });

  it("still alerts on a failed push or scheduled run, naming it", () => {
    const nightly = { name: "B2C quiz E2E (nightly)", event: "schedule", head_branch: "main", status: "completed", conclusion: "failure" };
    const run = pickJudgedRun([prGhost("Unit tests"), nightly, pushOk]);
    expect(run).toBe(nightly);
    expect(assessSyncCheck({ branch: "main", ageHours: 2, workflowConclusion: run!.conclusion!, workflowLabel: "B2C quiz E2E (nightly) on main" })).toEqual({
      failed: true,
      message: "Latest workflow concluded: failure (B2C quiz E2E (nightly) on main)",
    });
  });

  it("has nothing to judge when every run is a pull-request run or the list is missing", () => {
    expect(pickJudgedRun([prGhost("Unit tests")])).toBeNull();
    expect(pickJudgedRun(undefined)).toBeNull();
  });

  it("the edge function judges the picked run, not simply the newest", () => {
    const source = readFileSync(resolve(__dirname, "../../supabase/functions/github-sync-check/index.ts"), "utf8");
    expect(source).toContain("pickJudgedRun(wfJson?.workflow_runs)");
    expect(source).not.toContain("actions/runs?per_page=1`");
  });
});
