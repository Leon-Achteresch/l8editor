import { propertyTexts } from "@/editor/inspector/lib/property-texts";
import type { GuideHop } from "../types/guide-route";
import type { GuideRun, GuideWorld } from "../types/guide-run";
import { anchorInfo } from "./guide-anchors";
import { isAlreadyAnimated } from "./guide-goals";
import { isElsewhere } from "./guide-run";
import { guideLayer } from "./guide-values";

const ANIMATED = "Diese Ebene hat hier schon eine Animation, die erhalten bleibt. Überspring den Schritt oder nimm eine andere Ebene.";
const DIRECTIONS = { up: "nach oben", down: "nach unten", left: "nach links", right: "nach rechts" };

function openText(hop: GuideHop, run: GuideRun, world: GuideWorld) {
  if (hop.anchor === "timeline.layer") return `Klick zuerst in der Timeline auf die Ebene „${guideLayer(world, run)?.name ?? ""}“.`;
  if (hop.anchor === "effects.entry") return `Klick in der Liste auf „${propertyTexts()?.germanEffectName(hop.value ?? "") ?? hop.value}“.`;
  return `Klick zuerst auf „${anchorInfo(hop.anchor).label}“.`;
}

function missingText(hop: GuideHop, run: GuideRun, world: GuideWorld) {
  if (anchorInfo(hop.anchor).scope === "layer" && !guideLayer(world, run)) {
    return "Die Ebene dazu gibt es nicht mehr. Hol sie mit „Rückgängig“ zurück oder beende die Führung.";
  }
  return anchorInfo(hop.anchor).missing ?? `„${anchorInfo(hop.anchor).label}“ ist gerade nicht zu sehen. Mach das Fenster größer oder schließ den KI-Chat.`;
}

export function hopText(hop: GuideHop | null, run: GuideRun, world: GuideWorld): string | null {
  if (isElsewhere(run, world)) return `Du bist in einer anderen Komposition. Öffne links unter „Medien“ wieder „${run.comp?.name}“ mit einem Doppelklick.`;
  if (hop?.reason === "target" && !run.review && isAlreadyAnimated(run.guide.steps[run.index].done, world, run)) return ANIMATED;
  switch (hop?.reason) {
    case "open": return openText(hop, run, world);
    case "confirm": return hop.anchor === "property.text.apply" ? "Klick jetzt auf den Haken." : `Klick jetzt auf „${anchorInfo(hop.anchor).label}“.`;
    case "pause": return "Halt zuerst die Vorschau an.";
    case "unlock": return "Die Ebene ist gesperrt. Klick auf das Schloss, um sie zu öffnen.";
    case "dialog": return "Schließ zuerst dieses Fenster.";
    case "scroll": return `Scroll hier ${DIRECTIONS[hop.direction ?? "down"]}.`;
    case "wait": return `„${anchorInfo(hop.anchor).label}“ ist gerade gesperrt. Lös eine angeheftete Vorschau oder warte kurz.`;
    case "missing": return missingText(hop, run, world);
    default: return null;
  }
}
