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
}

export interface SyncCheckResult {
  failed: boolean
  message: string
}

export function assessSyncCheck({ branch, ageHours, workflowConclusion }: SyncCheckInput): SyncCheckResult {
  if (workflowConclusion === 'failure' || workflowConclusion === 'timed_out') {
    return { failed: true, message: `Latest workflow concluded: ${workflowConclusion}` }
  }
  return { failed: false, message: `Healthy. Last commit ${ageHours?.toFixed(1) ?? '?'}h ago on ${branch}.` }
}
