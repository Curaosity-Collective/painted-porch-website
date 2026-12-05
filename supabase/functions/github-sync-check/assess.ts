// Decides whether a GitHub sync check is healthy, from what GitHub returned.
// Kept free of Deno imports so the site's Vitest suite can test it.
//
// A quiet repository is not a failure: the check no longer alerts when main has had
// no commits for a while. PPS Admin, 2026-12-04, removing the 72-hour alert: "Go with
// your recommendation, remove the no-commits alert". Only a failed or timed-out
// workflow run (and, before this, an unreachable repository) counts as a failure.

export interface SyncCheckInput {
  branch: string
  ageHours: number | null
  workflowConclusion: string | null
  /** Which run it was, for the alert: "<workflow> on <branch>". */
  workflowLabel?: string | null
}

export interface WorkflowRun {
  name?: string | null
  event?: string | null
  head_branch?: string | null
  status?: string | null
  conclusion?: string | null
}

/**
 * The run the check judges: the newest one not started by a pull request event.
 * A pull request's own checks gate that pull request. Lovable sync pull requests can also
 * create runs that wait for approval and never start (zero jobs); GitHub then closes them
 * as "failure" when the sync merges, which on 2026-12-05 sent a false alert even though
 * every check on Lovable's commit had passed. `runs` is newest first, as GitHub lists them.
 */
export function pickJudgedRun(runs: WorkflowRun[] | null | undefined): WorkflowRun | null {
  return (runs ?? []).find((run) => run?.event !== 'pull_request') ?? null
}

export interface SyncCheckResult {
  failed: boolean
  message: string
}

export function assessSyncCheck({ branch, ageHours, workflowConclusion, workflowLabel }: SyncCheckInput): SyncCheckResult {
  if (workflowConclusion === 'failure' || workflowConclusion === 'timed_out') {
    const which = workflowLabel ? ` (${workflowLabel})` : ''
    return { failed: true, message: `Latest workflow concluded: ${workflowConclusion}${which}` }
  }
  return { failed: false, message: `Healthy. Last commit ${ageHours?.toFixed(1) ?? '?'}h ago on ${branch}.` }
}
