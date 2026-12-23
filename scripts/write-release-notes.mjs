import { appendFile, readFile, writeFile } from "node:fs/promises";
import { mergeHistory, notesFromModel, notesFromRules, releaseEntry, releaseMarkdown, withSecurityNote } from "./lib/release-notes.mjs";
import { askModel, promptInput } from "./lib/release-notes-model.mjs";

const ATTEMPTS = 2;
const ANSWER_TIMEOUT_MS = 25 * 60 * 1000;

const { version, date, changes, pullRequests, history } = JSON.parse(await readFile("release-plan.json", "utf8"));

async function modelEntry(url) {
  const input = promptInput(changes, pullRequests);
  console.log(`The model reads ${JSON.parse(input).commits.length} of ${changes.length} changes.`);
  for (let seed = 1; seed <= ATTEMPTS; seed += 1) {
    try {
      const answer = await askModel({ url, input, seed, timeoutMs: ANSWER_TIMEOUT_MS });
      return releaseEntry(version, date, withSecurityNote(notesFromModel(answer, changes.length), changes));
    } catch (error) {
      console.warn(`::warning::Attempt ${seed} of the notes model was rejected: ${String(error.message).replace(/\s+/g, " ").slice(0, 300)}`);
    }
  }
  return null;
}

const reviewed = history.find((release) => release.version === version);
const written = !reviewed && process.env.NOTES_MODEL_URL && changes.some(({ security }) => !security) ? await modelEntry(process.env.NOTES_MODEL_URL) : null;
const entry = reviewed ? { ...reviewed, date } : written ?? releaseEntry(version, date, notesFromRules(changes));
await writeFile("release-notes.json", `${JSON.stringify(mergeHistory(entry, history), null, 2)}\n`);
await writeFile("release-notes.md", `${releaseMarkdown(entry)}\n`);
const summary = `Notes for ${version} ${reviewed ? "taken from the repository" : written ? "written by the model" : "built from the commit titles"}.\n\n${releaseMarkdown(entry)}\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
