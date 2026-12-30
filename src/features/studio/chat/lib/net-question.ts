import { FONT_TOOL, SKILL_TOOL } from "../../lib/studio-tools";

const KEPT = "aus deinem Projekt geht nichts mit.";

export function netQuestion(tool: string, args: unknown): { title: string; text: string } | null {
  const { add, search }: { add?: unknown; search?: unknown } = typeof args === "object" && args !== null ? args : {};
  if (tool === SKILL_TOOL) return {
    title: "Auf GitHub nach Skills suchen?",
    text: `Die KI sucht Skills${typeof search === "string" ? ` zu „${search}“` : ""}. GitHub sieht dabei das Suchwort und deine Internet-Adresse, ${KEPT}`,
  };
  if (tool !== FONT_TOOL) return null;
  const wanted = typeof add === "string" ? `Die KI möchte „${add}“ ins Projekt holen.` : typeof search === "string" ? `Die KI sucht eine Schrift zu „${search}“.` : "Die KI möchte eine Schrift ins Projekt holen.";
  return { title: "Schriften von Google laden?", text: `${wanted} Google sieht dabei deine Internet-Adresse, ${KEPT}` };
}
