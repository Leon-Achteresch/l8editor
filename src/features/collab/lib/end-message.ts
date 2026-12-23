import type { CollabStatus } from "../types/collab";

const PERCENT = new Intl.NumberFormat("de", { style: "percent", maximumFractionDigits: 0 });

export function mediaMessage({ role, media, mediaProblem }: CollabStatus) {
  if (mediaProblem) return `Nicht alle Medien sind angekommen. ${mediaProblem}`;
  if (media === null) return null;
  return role === "host" ? "Medien werden für die Gäste vorbereitet …" : media < 1 ? `Medien werden übertragen · ${PERCENT.format(media)}` : "Medien werden geprüft …";
}

const SINCE = "Stellst du den Stand davor wieder her, fehlen alle Änderungen seit ihrem Beginn, auch die nach ihrem Ende.";
const COPY = "Das Projekt ist jetzt deine eigene Kopie.";

export function endMessage({ role, ended, participants, backup }: CollabStatus) {
  if (role === "host") {
    const over = "Die gemeinsame Sitzung ist beendet.";
    const told = ended === "projectSwitched" ? `Du hast das Projekt gewechselt. ${over}` : backup && over;
    return backup ? `${told} ${SINCE}` : told;
  }
  const host = participants.find((person) => person.id === 0)?.name ?? "Der Gastgeber";
  switch (ended) {
    case "stopped": return `${host} hat die Sitzung beendet. ${COPY}`;
    case "projectSwitched": return `${host} hat ein anderes Projekt geöffnet. ${COPY}`;
    case "removed": return `${host} hat dich aus der Sitzung entfernt. ${COPY}`;
    case "lost": return `Die Verbindung zu ${host} ist weg. ${COPY}`;
    case "left": return `Du hast die Sitzung verlassen. ${COPY}`;
    default: return null;
  }
}
