import { NOTE_HEADINGS } from "./lib/note-headings";
import { NOTE_KINDS } from "./lib/release-notes-schema";
import type { ReleaseNotesProps } from "./types/whats-new";

export function ReleaseNotes({ release }: ReleaseNotesProps) {
  const language = document.documentElement.lang.startsWith("en") ? "en" : "de";
  return NOTE_KINDS.filter((kind) => release[kind].length > 0).map((kind) => <section key={kind} className="release-notes-kind">
    <h5>{NOTE_HEADINGS[language][kind]}</h5>
    <ul>{release[kind].map((note) => <li key={note.en}>{note[language]}</li>)}</ul>
  </section>);
}
