import { execFileSync } from "node:child_process";

const SHIPPED = [/^src\//, /^src-tauri\//, /^public\//, /^index\.html$/, /^package\.json$/, /^bun\.lock$/, /^vite\.config\.ts$/];
const NOT_SHIPPED = [/\.test\.[cm]?[jt]sx?$/, /^src\/test\//, /(^|\/)(tests?|examples|benches)\//, /(^|[/_])tests?\.rs$/, /\/release-notes\.json$/, /\.md$/];
const CONVENTIONAL = /^([a-z]+)(?:\([^)]*\))?(!)?:\s+(.+)$/i;
const CONVENTIONAL_KINDS = { feat: "new", feature: "new", fix: "fixed", bugfix: "fixed", hotfix: "fixed", security: "fixed", revert: "fixed" };
const OTHER_TYPES = ["build", "chore", "perf", "refactor", "ui"];
const INTERNAL_TYPES = ["ci", "doc", "docs", "style", "test", "tests"];
const VERB_KINDS = {
  new: ["add", "connect", "create", "generate", "implement", "introduce", "offer", "support", "teach"],
  fixed: ["avoid", "correct", "expect", "fix", "handle", "keep", "prevent", "repair", "resolve", "restore", "stop"],
};
const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:\s/m;
const NO_NOTES_TRAILER = /^Release-Notes:\s*none\s*$/im;
const SECURITY_TRAILER = /^Release-Notes:\s*security\s*$/im;
const SECURITY = /\b(?:security|vulnerab\w*|exploit\w*|malicious|untrusted|sandbox\w*|spoof\w*|inject(?:ion|ed)|confine|detours?|never an instruction|allowed? folders?|(?:inside|outside|beyond) the project|network (?:shares?|folders?)|on a share|only where the user|agents? may|chat may|agents? names? a file|ask(?:s|ing)? before|without (?:asking|a question)|confirmations?|path traversal|symlinks?|harden\w*)\b/i;
const REVERTED_COMMIT = /^This reverts commit ([a-f0-9]{7,40})/m;
const PULL_REQUEST = /^Merge pull request #(\d+) from (\S+)/;
const INTEGRATION_BRANCH = /\/(development|dev|main)$/;
const GIT_OUTPUT_LIMIT = 512 * 1024 * 1024;

function git(cwd, args) {
  return execFileSync("git", ["-c", "core.quotePath=false", ...args], { cwd, encoding: "utf8", maxBuffer: GIT_OUTPUT_LIMIT });
}

export function classifyChange({ subject, body = "", files }) {
  const shipped = files.some((file) => SHIPPED.some((pattern) => pattern.test(file)) && !NOT_SHIPPED.some((pattern) => pattern.test(file)));
  if (!shipped || NO_NOTES_TRAILER.test(body)) return null;
  const conventional = subject.match(CONVENTIONAL);
  const breaking = Boolean(conventional?.[2]) || BREAKING_FOOTER.test(body);
  const type = conventional?.[1].toLowerCase();
  const security = type === "security" || SECURITY_TRAILER.test(body) || SECURITY.test(subject);
  if (Object.hasOwn(CONVENTIONAL_KINDS, type) || OTHER_TYPES.includes(type) || INTERNAL_TYPES.includes(type)) {
    if (INTERNAL_TYPES.includes(type) && !breaking) return null;
    return { kind: CONVENTIONAL_KINDS[type] ?? "improved", title: conventional[3], breaking, security };
  }
  const verb = subject.split(/\s/, 1)[0].toLowerCase();
  const kind = Object.keys(VERB_KINDS).find((candidate) => VERB_KINDS[candidate].includes(verb)) ?? "improved";
  return { kind, title: subject, breaking, security };
}

export function withoutReverted(commits) {
  const dropped = new Set();
  for (const commit of commits) {
    if (dropped.has(commit.sha)) continue;
    const target = commit.body.match(REVERTED_COMMIT)?.[1];
    const reverted = target && commits.find(({ sha }) => sha.startsWith(target));
    if (reverted) {
      dropped.add(reverted.sha);
      dropped.add(commit.sha);
    }
  }
  return commits.filter(({ sha }) => !dropped.has(sha));
}

export function readCommits(cwd, range) {
  const fields = git(cwd, ["log", "--no-merges", "--name-only", "--format=%x00%H%x00%s%x00%b%x00", ...range]).split("\0").slice(1);
  const commits = [];
  for (let index = 0; index + 3 < fields.length; index += 4) {
    const [sha, subject, body, files] = fields.slice(index, index + 4);
    commits.push({ sha, subject, body, files: files.split("\n").filter(Boolean) });
  }
  return commits;
}

export function readPullRequests(cwd, range) {
  const fields = git(cwd, ["log", "--merges", "--format=%x00%s%x00%b%x00", ...range]).split("\0").slice(1);
  const titles = [];
  for (let index = 0; index + 1 < fields.length; index += 3) {
    const merge = fields[index].match(PULL_REQUEST);
    const title = fields[index + 1].split("\n").find((line) => line.trim())?.trim();
    if (merge && title && !INTEGRATION_BRANCH.test(merge[2]) && !SECURITY.test(title)) titles.push(title);
  }
  return titles;
}

export function collectChanges(cwd, range) {
  const commits = withoutReverted(readCommits(cwd, range));
  const changes = commits.flatMap((commit) => {
    const change = classifyChange(commit);
    return change ? [{ ...change, body: commit.body.trim() }] : [];
  });
  return { changes, pullRequests: readPullRequests(cwd, range) };
}

export function changeLevel(changes) {
  if (changes.some(({ breaking }) => breaking)) return "major";
  return changes.some(({ kind }) => kind === "new") ? "minor" : "patch";
}
