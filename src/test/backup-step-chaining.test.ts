import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/**
 * The first scheduled weekly backup (2026-11-29) advanced one table or file every
 * 20 minutes: no step started the next one, so only the auto-backup-process-queue cron
 * moved it, and that job waits for a run to look stalled (15 minutes). Each step now
 * starts the next one after it has saved its progress. PPS Admin approved the fix: "Yes".
 */
const source = readFileSync(
  resolve(__dirname, "../../supabase/functions/auto-backup/index.ts"),
  "utf8",
);

function body(name: string): string {
  const start = source.indexOf(`function ${name}(`);
  expect(start, `${name} exists`).toBeGreaterThan(-1);
  const next = source.indexOf("\nasync function ", start + 1);
  const nextSync = source.indexOf("\nfunction ", start + 1);
  const ends = [next, nextSync].filter((i) => i > -1);
  return source.slice(start, ends.length ? Math.min(...ends) : undefined);
}

describe("auto-backup steps chain to the next step", () => {
  it("queueNextStep starts the next step in the background and never throws", () => {
    const fn = body("queueNextStep");
    expect(fn).toContain("scheduleProcess(runId)");
    expect(fn).toContain(".catch(");
    expect(fn).toContain("waitUntil");
    expect(fn).not.toMatch(/await\s+scheduleProcess/);
  });

  it("an unfinished run queues its next step; a finished one does not", () => {
    const fn = body("processBackupRun");
    const finalize = fn.indexOf("return await finalizeBackup(sb, state);");
    const chain = fn.indexOf("queueNextStep(runId);");
    const keepGoing = fn.indexOf("return { ok: true, stage: state.stage };");
    expect(finalize).toBeGreaterThan(-1);
    expect(chain).toBeGreaterThan(finalize);
    expect(keepGoing).toBeGreaterThan(chain);
    expect(fn.match(/queueNextStep\(/g)).toHaveLength(1);
  });

  it("the stalled-run cron stays as the fallback", () => {
    expect(source).toContain("const STALLED_RUN_MS = 15 * 60 * 1000;");
    expect(body("processNextRunningRun")).toContain("processBackupRun(stalled.id)");
  });
});
