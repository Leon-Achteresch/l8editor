import { compareVersions } from "../../src/features/release-notes/lib/compare-versions.ts";
import { NOTE_HEADINGS } from "../../src/features/release-notes/lib/note-headings.ts";
import { MAX_NOTE_LENGTH, MAX_RELEASES, NOTE_KINDS, isSafeNoteText, releaseHistorySchema, releaseSchema } from "../../src/features/release-notes/lib/release-notes-schema.ts";

const INTERNAL_ONLY = { de: "Kleinere Verbesserungen unter der Haube.", en: "Small improvements under the hood." };
const SECURITY_NOTE = { de: "Sicherheit verbessert: deine Dateien und Projekte sind besser geschützt.", en: "Security improved: your files and projects are better protected." };
const RULE_NOTES_PER_KIND = 15;

function plainSubject(title) {
  const text = title.replace(/\s*\(#\d+\)\.?\s*$/, "").replace(/[`\\]/g, "").replace(/[\p{Cc}\p{Cf}]/gu, " ").replace(/\s+/g, " ").trim().replace(/\.$/, "");
  const short = text.length > MAX_NOTE_LENGTH ? `${text.slice(0, MAX_NOTE_LENGTH - 1).replace(/\s+\S*$/, "")}…` : text;
  return short.charAt(0).toUpperCase() + short.slice(1);
}

export function withSecurityNote(notes, changes) {
  return changes.some(({ security }) => security) ? { ...notes, improved: [...notes.improved, SECURITY_NOTE] } : notes;
}

export function notesFromRules(changes) {
  const written = Object.fromEntries(NOTE_KINDS.map((kind) => {
    const titles = [...new Set(changes.filter((change) => change.kind === kind && !change.security).map(({ title }) => plainSubject(title)))];
    const shown = titles.filter((title) => title.length >= 3 && isSafeNoteText(title)).slice(0, RULE_NOTES_PER_KIND);
    const hidden = titles.length - shown.length;
    const entries = shown.map((title) => ({ de: title, en: title }));
    if (hidden > 0) entries.push({ de: `Dazu ${hidden === 1 ? "eine weitere Änderung" : `${hidden} weitere Änderungen`}.`, en: `Plus ${hidden} more ${hidden === 1 ? "change" : "changes"}.` });
    return [kind, entries];
  }));
  const notes = withSecurityNote(written, changes);
  return NOTE_KINDS.some((kind) => notes[kind].length > 0) ? notes : { ...notes, improved: [INTERNAL_ONLY] };
}

export function notesFromModel(answer, changeCount) {
  if (!Array.isArray(answer?.notes)) throw new Error("The model did not return a list of notes.");
  const notes = Object.fromEntries(NOTE_KINDS.map((kind) => [kind, []]));
  const seen = new Set();
  for (const note of answer.notes) {
    if (!Object.hasOwn(notes, note?.kind)) throw new Error("The model returned an unknown kind of note.");
    const sources = note.commits;
    if (!Array.isArray(sources) || !sources.length || !sources.every((source) => Number.isInteger(source) && source >= 1 && source <= changeCount)) {
      throw new Error("The model returned a note without a matching commit.");
    }
    if (seen.has(note.en) || seen.has(note.de)) continue;
    seen.add(note.en).add(note.de);
    notes[note.kind].push({ de: note.de, en: note.en });
  }
  return notes;
}

export function releaseEntry(version, date, notes) {
  return releaseSchema.parse({ version, date, ...notes });
}

export function requireMatchingNotes(history, { published, version, reserved }) {
  const other = history.find((release) => published && release.version !== version && !reserved.includes(release.version) && compareVersions(release.version, published) > 0);
  if (other) throw new Error(`release-notes.json holds notes for ${other.version}, but this release is ${version}. Correct the version of that entry.`);
}

export function mergeHistory(entry, ...histories) {
  const releases = new Map();
  for (const release of [entry, ...histories.flat()]) if (!releases.has(release.version)) releases.set(release.version, release);
  const newestFirst = [...releases.values()].sort((left, right) => compareVersions(right.version, left.version));
  return releaseHistorySchema.parse(newestFirst.filter(({ version }) => compareVersions(version, entry.version) <= 0).slice(0, MAX_RELEASES));
}

function escapeMarkdown(text) {
  return text.replace(/[\\`*_{}[\]()#+!|<>~&]/g, "\\$&");
}

function section(release, language, format) {
  return NOTE_KINDS.filter((kind) => release[kind].length > 0)
    .map((kind) => format(NOTE_HEADINGS[language][kind], release[kind].map((note) => note[language])))
    .join("\n\n");
}

export function releaseMarkdown(release) {
  const format = (heading, notes) => `### ${heading}\n\n${notes.map((note) => `- ${escapeMarkdown(note)}`).join("\n")}`;
  return ["en", "de"].map((language) => `## ${NOTE_HEADINGS[language].title}\n\n${section(release, language, format)}`).join("\n\n");
}

export function releasePlainText(release, language) {
  return section(release, language, (heading, notes) => `${heading}\n${notes.map((note) => `• ${note}`).join("\n")}`);
}
