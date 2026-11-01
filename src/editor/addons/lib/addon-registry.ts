import type { AddonDefinition } from "../types/addons";
import { Scissors } from "lucide-react";
import { TextMatchCut } from "../TextMatchCut";

export const ADDONS: readonly AddonDefinition[] = [
  { id: "text-match-cut", name: "Text Match Cut", description: "Ein Wort als Anker. Neue Ausschnitte mit jedem Schnitt.", category: "Text & Motion", Icon: Scissors, Tool: TextMatchCut },
];
