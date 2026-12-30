import type { StudioProject, StudioThread, StudioThreadMeta } from "../../../src/features/studio/types/studio-thread";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const MANY_CHATS = 500;

const path = (name: string) => `C:/Videos/L8 Studio/${name}/${name}.ecproj`;

export function studioProjects(kind: string): StudioProject[] {
  const now = Date.now();
  const thread = (project: string | null, id: string, title: string, age: number, more: Partial<StudioThreadMeta> = {}): StudioThreadMeta =>
    ({ id, project, title, createdAt: now - age - HOUR, updatedAt: now - age, archived: false, unread: false, pinned: false, order: null, parent: null, ...more });
  const group = (name: string, threads: StudioThreadMeta[], exists = true): StudioProject => ({ path: threads[0].project, name, updatedAt: threads[0].updatedAt, exists, threads });
  if (kind === "empty") return [];
  if (kind === "many") return Array.from({ length: 25 }, (_, project) => group(`Projekt ${project + 1}`, Array.from({ length: MANY_CHATS / 25 }, (_, chat) =>
    thread(path(`Projekt ${project + 1}`), `chat-${project}-${chat}`, `Schnitt ${chat + 1} für Projekt ${project + 1}`, project * DAY + chat * HOUR))));
  const [film, intro, reise, alt] = ["Produktfilm", "Kanal-Intro", "Reise nach Norden", "Messe 2025"].map(path);
  return [
    group("Produktfilm", [
      thread(film, "film-schnitt", "Schneller Schnitt mit Musik im Takt", 4 * MINUTE),
      thread(film, "film-untertitel", "Untertitel Wort für Wort", 50 * MINUTE, { unread: true }),
      thread(film, "film-hochkant", "Hochkant-Fassung für kurze Clips mit einem ziemlich langen Titel", 5 * HOUR),
    ]),
    group("Kanal-Intro", [thread(intro, "intro-logo", "Logo fliegt ein", 20 * MINUTE), thread(intro, "intro-farben", "Farben anpassen", 2 * DAY)]),
    group("Reise nach Norden", [thread(reise, "reise-karte", "Karte mit Route", 3 * HOUR), thread(reise, "reise-alt", "Erster Entwurf", 9 * DAY, { archived: true })]),
    group("Messe 2025", [thread(alt, "messe-rueckblick", "Rückblick", 40 * DAY)], false),
    group("Ohne Projekt", [thread(null, "idee", "Idee für ein Erklärvideo", 6 * DAY)]),
  ];
}

export function studioThread(projects: StudioProject[], id: string): StudioThread {
  const meta = projects.flatMap((project) => project.threads).find((thread) => thread.id === id);
  if (!meta) throw new Error("Chat nicht gefunden");
  return { ...meta, transcript: { messages: [
    { role: "user", content: [{ type: "text", text: "Mach aus den drei Clips einen schnellen Schnitt im Takt der Musik." }] },
    { role: "assistant", content: [{ type: "text", text: "Fertig: Die Schnitte liegen auf dem Takt, der Titel kommt nach einer halben Sekunde." }] },
  ], pendingResults: [], local: false }, queue: [], versions: [], answers: [] };
}
