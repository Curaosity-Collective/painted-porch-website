// Weekly branch tidy (.github/workflows/branch-tidy.yml). Deletes branches that are fully
// on main and idle for a week; lists the rest that hold commits main lacks for a person
// to look at. Rules and reasons: scripts/lib/branch-tidy-rules.mjs.
//
// Env: GITHUB_REPOSITORY, GH_TOKEN, DRY_RUN ("true" lists without deleting),
// GITHUB_STEP_SUMMARY (optional).
import { appendFileSync } from "node:fs";
import { planTidy } from "./lib/branch-tidy-rules.mjs";

const repo = process.env.GITHUB_REPOSITORY;
const token = process.env.GH_TOKEN;
const dryRun = process.env.DRY_RUN === "true";
if (!repo || !token) throw new Error("GITHUB_REPOSITORY and GH_TOKEN are required");

async function gh(path, method = "GET") {
  const res = await fetch(`https://api.github.com/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "pps-branch-tidy",
    },
  });
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
  return res.status === 204 ? null : res.json();
}

async function all(path) {
  const out = [];
  for (let page = 1; ; page++) {
    const sep = path.includes("?") ? "&" : "?";
    const batch = await gh(`${path}${sep}per_page=100&page=${page}`);
    out.push(...batch);
    if (batch.length < 100) return out;
  }
}

const refPath = (name) => name.split("/").map(encodeURIComponent).join("/");

const { default_branch: defaultBranch } = await gh(`repos/${repo}`);
const rawBranches = await all(`repos/${repo}/branches`);
const openPrHeads = (await all(`repos/${repo}/pulls?state=open`))
  .filter((pr) => pr.head?.repo?.full_name === repo)
  .map((pr) => pr.head.ref);

const branches = [];
for (const b of rawBranches) {
  const commit = await gh(`repos/${repo}/commits/${b.commit.sha}`);
  const aheadBy = b.name === defaultBranch
    ? 0
    : (await gh(`repos/${repo}/compare/${encodeURIComponent(defaultBranch)}...${b.commit.sha}`)).ahead_by;
  branches.push({
    name: b.name,
    sha: b.commit.sha,
    protected: b.protected,
    lastCommitDate: commit.commit.committer.date,
    aheadBy,
  });
}

const plan = planTidy({ branches, defaultBranch, openPrHeads, now: new Date() });
const shaOf = new Map(branches.map((b) => [b.name, b.sha]));

const deleted = [];
const skipped = [];
for (const { name, reason } of plan.remove) {
  if (dryRun) { deleted.push({ name, reason: `${reason} (dry run, not deleted)` }); continue; }
  // Delete only the commit that was checked: a push since then means someone is using it.
  const ref = await gh(`repos/${repo}/git/ref/heads/${refPath(name)}`);
  if (ref.object.sha !== shaOf.get(name)) { skipped.push({ name, reason: "moved since it was checked" }); continue; }
  await gh(`repos/${repo}/git/refs/heads/${refPath(name)}`, "DELETE");
  deleted.push({ name, reason: `${reason}; tip ${ref.object.sha.slice(0, 7)}` });
}

const section = (title, rows) =>
  `### ${title} (${rows.length})\n\n${rows.length ? rows.map((r) => `- \`${r.name}\`: ${r.reason}`).join("\n") : "_None._"}\n`;
const summary = [
  `## Branch tidy${dryRun ? " (dry run)" : ""}`,
  section(dryRun ? "Would delete" : "Deleted", deleted),
  section("For a person to review: commits not on main", plan.review),
  section("Skipped", skipped),
  section("Kept", plan.keep),
].join("\n");
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary);
