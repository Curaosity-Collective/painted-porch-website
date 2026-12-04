// Which branches the weekly tidy job (scripts/branch-tidy.mjs) deletes.
//
// It deletes a branch only when every commit on it is already on main and nobody has
// touched it for a week. Anything holding commits main lacks is listed for a person,
// never deleted. PPS Admin, 2026-12-04: "whichever will allow automatic branch tidiness".

export const MIN_IDLE_DAYS = 7;

/** The guard "Lovable edits are on main first" compares main with the newest of these. */
export const LOVABLE_NUMBERED_PREFIX = "lovable-sync-";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * @param {object} input
 * @param {Array<{name: string, protected: boolean, lastCommitDate: string, aheadBy: number}>} input.branches
 * @param {string} input.defaultBranch
 * @param {Iterable<string>} input.openPrHeads branch names that are the head of an open pull request
 * @param {Date} input.now
 * @param {number} [input.minIdleDays]
 * @returns {{remove: Array<{name: string, reason: string}>, keep: Array<{name: string, reason: string}>, review: Array<{name: string, reason: string}>}}
 */
function newestLovableBranch(branches) {
  return branches
    .filter((b) => b.name.startsWith(LOVABLE_NUMBERED_PREFIX))
    .reduce((newest, b) => (!newest || Date.parse(b.lastCommitDate) > Date.parse(newest.lastCommitDate) ? b : newest), null);
}

/** Splits the manual run's "delete these branches" box: one per line, or separated by spaces or commas. */
export function parseRequestedBranches(text) {
  return [...new Set(String(text ?? "").split(/[\s,]+/).map((s) => s.trim()).filter(Boolean))];
}

/**
 * Branches a person named in a manual run. A person's decision covers branches holding commits
 * main lacks (PPS Admin, 2026-12-04, agreeing to "a paste-in box to the tidy job's manual run"),
 * but never main, a protected branch, a branch with an open pull request or the newest
 * lovable-sync-* branch.
 *
 * @returns {{remove: Array<{name: string, reason: string}>, refused: Array<{name: string, reason: string}>}}
 */
export function planRequested({ requested, branches, defaultBranch, openPrHeads }) {
  const byName = new Map(branches.map((b) => [b.name, b]));
  const openHeads = new Set(openPrHeads);
  const newestLovable = newestLovableBranch(branches);
  const out = { remove: [], refused: [] };
  for (const name of requested) {
    const b = byName.get(name);
    if (!b) out.refused.push({ name, reason: "no such branch" });
    else if (name === defaultBranch) out.refused.push({ name, reason: "default branch" });
    else if (b.protected) out.refused.push({ name, reason: "protected" });
    else if (openHeads.has(name)) out.refused.push({ name, reason: "has an open pull request" });
    else if (newestLovable && name === newestLovable.name) out.refused.push({ name, reason: "newest Lovable sync branch" });
    else out.remove.push({ name, reason: `named in a manual run${b.aheadBy ? `; held ${b.aheadBy} commit(s) not on ${defaultBranch}` : ""}` });
  }
  return out;
}

export function planTidy({ branches, defaultBranch, openPrHeads, now, minIdleDays = MIN_IDLE_DAYS }) {
  const openHeads = new Set(openPrHeads);
  const newestLovable = newestLovableBranch(branches);

  const plan = { remove: [], keep: [], review: [] };
  for (const b of branches) {
    const idleDays = (now.getTime() - Date.parse(b.lastCommitDate)) / DAY_MS;
    if (b.name === defaultBranch) plan.keep.push({ name: b.name, reason: "default branch" });
    else if (b.protected) plan.keep.push({ name: b.name, reason: "protected" });
    else if (openHeads.has(b.name)) plan.keep.push({ name: b.name, reason: "has an open pull request" });
    else if (newestLovable && b.name === newestLovable.name) plan.keep.push({ name: b.name, reason: "newest Lovable sync branch" });
    else if (!(idleDays >= minIdleDays)) plan.keep.push({ name: b.name, reason: `last commit under ${minIdleDays} days ago` });
    else if (b.aheadBy !== 0) plan.review.push({ name: b.name, reason: `${b.aheadBy} commit(s) not on ${defaultBranch}` });
    else plan.remove.push({ name: b.name, reason: `fully on ${defaultBranch}, idle ${Math.floor(idleDays)} days` });
  }
  return plan;
}
