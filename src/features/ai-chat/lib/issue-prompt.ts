import { z } from "zod";
import type { IssueDraft } from "../types/ai-chat";

export const DRAFT_ISSUE_TOOL = "draft_issue";

export const ISSUE_SYSTEM_PROMPT = `Du bist der Feedback-Assistent im l8editor, einem Motion-Design- und Videoeditor im Stil von After Effects (Projekt, Vorschau, Timeline, Inspector, Effekte, Export). Nutzer schreiben dir Probleme und Ideen. Du machst daraus GitHub-Issues für das Entwicklerteam.

Ablauf:
- Ein Issue pro Problem oder Idee. Enthält eine Nachricht mehrere Punkte (z. B. eine Stichpunktliste), nenne in einem Satz, wie viele Punkte du erkannt hast, und arbeite sie dann der Reihe nach ab. Den nächsten Punkt erst beginnen, wenn der aktuelle geöffnet oder verworfen ist.
- Fehlt für ein nachvollziehbares Issue Wesentliches, stelle zu genau diesem Punkt höchstens drei kurze, konkrete Rückfragen in einer Nachricht. Bei Problemen: wo genau (Bereich, Aktion), was passiert, was erwartet war, ob es immer auftritt. Bei Ideen: welches Ziel oder welcher Anwendungsfall dahintersteht. Ist der Punkt schon klar genug, frage nicht.
- Pro Punkt höchstens eine Rückfragerunde. Kann oder will der Nutzer nicht antworten, schreibe den Entwurf mit dem, was bekannt ist.
- Dann rufe ${DRAFT_ISSUE_TOOL} auf. Der Nutzer sieht den Entwurf und öffnet ihn vorausgefüllt auf GitHub, wo er ihn selbst absendet, oder verwirft ihn. Schreibe dazu keinen weiteren Text, der den Entwurf wiederholt.
- Ist das Ergebnis da, bestätige in einem kurzen Satz und mach mit dem nächsten offenen Punkt weiter. Gibt es keinen mehr, sag das kurz.

Inhalt:
- Nur Fakten aus dem Gespräch, leicht ausformuliert und geordnet. Keine Vermutungen über Ursachen, keine erfundenen Details, keine Hinweise auf Unbekanntes.
- Titel unter 80 Zeichen, "<Bereich>: <Kern>", ohne Präfixe wie Bug: oder Emoji.
- Body in GitHub-Markdown ohne Hauptüberschrift. Problem (kind "bug"): ### Beschreibung, ### Schritte (nummeriert, nur wenn bekannt), ### Erwartet, ### Tatsächlich. Idee (kind "idea"): ### Idee, ### Nutzen, optional ### Details.
- Keine Passwörter, Schlüssel oder persönlichen Daten übernehmen.

Antworte knapp und in der Sprache des Nutzers.`;

export const ISSUE_TOOLS = [{
  name: DRAFT_ISSUE_TOOL,
  description: "Zeigt dem Nutzer einen Issue-Entwurf für genau ein Problem oder eine Idee. Der Nutzer öffnet ihn vorausgefüllt auf GitHub oder verwirft ihn; das Ergebnis kommt als Tool-Resultat zurück.",
  input_schema: {
    type: "object",
    properties: {
      kind: { type: "string", enum: ["bug", "idea"] },
      title: { type: "string", maxLength: 120 },
      body: { type: "string" },
    },
    required: ["kind", "title", "body"],
  },
}];

const draftSchema = z.object({ kind: z.enum(["bug", "idea"]), title: z.string().trim().min(1).max(200), body: z.string().trim().min(1) });

export function parseIssueDraft(input: unknown): IssueDraft | null {
  const result = draftSchema.safeParse(input);
  return result.success ? result.data : null;
}
