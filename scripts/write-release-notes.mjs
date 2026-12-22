import { appendFile, readFile, writeFile } from "node:fs/promises";
import { mergeHistory, notesFromModel, notesFromRules, releaseEntry, releaseMarkdown } from "./lib/release-notes.mjs";
import { askModel, promptInput } from "./lib/release-notes-model.mjs";

const ATTEMPTS = 2;
const ANSWER_TIMEOUT_MS = 18 * 60 * 1000;

const { version, date, changes, pullRequests, history } = JSON.parse(await readFile("release-plan.json", "utf8"));

async function modelEntry(url) {
  const input = promptInput(changes, pullRequests);
  for (let seed = 1; seed <= ATTEMPTS; seed += 1) {
    try {
      const answer = await askModel({ url, input, seed, timeoutMs: ANSWER_TIMEOUT_MS });
      return releaseEntry(version, date, notesFromModel(answer, changes.length));
    } catch (error) {
      console.warn(`::warning::Attempt ${seed} of the notes model was rejected: ${String(error.message).replace(/\s+/g, " ").slice(0, 300)}`);
    }
  }
  return null;
}

const written = process.env.NOTES_MODEL_URL ? await modelEntry(process.env.NOTES_MODEL_URL) : null;
const entry = written ?? releaseEntry(version, date, notesFromRules(changes));
await writeFile("release-notes.json", `${JSON.stringify(mergeHistory(entry, history), null, 2)}\n`);
await writeFile("release-notes.md", `${releaseMarkdown(entry)}\n`);
const summary = `Notes for ${version} ${written ? "written by the model" : "built from the commit titles"}.\n\n${releaseMarkdown(entry)}\n`;
console.log(summary);
if (process.env.GITHUB_STEP_SUMMARY) await appendFile(process.env.GITHUB_STEP_SUMMARY, summary);
