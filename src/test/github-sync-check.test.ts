import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assessSyncCheck } from "../../supabase/functions/github-sync-check/assess";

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
