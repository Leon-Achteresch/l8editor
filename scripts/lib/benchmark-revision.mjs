import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function extractBenchmarkRevision(ref, directory, paths = []) {
  const commit = execFileSync("git", ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`], { encoding: "utf8" }).trim();
  const temporary = mkdtempSync(join(tmpdir(), "l8-benchmark-archive-"));
  try {
    const archive = join(temporary, "source.tar");
    execFileSync("git", ["archive", "--format=tar", `--output=${archive}`, commit, "--", ...paths]);
    execFileSync("tar", ["-xf", archive, "-C", directory]);
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
}
