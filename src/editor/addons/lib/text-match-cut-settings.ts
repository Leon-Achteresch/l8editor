import { MAX_MATCH_CUT_CHARACTERS, matchCutTextLength } from "./text-match-cut-text";
import { z } from "zod";
import type { TextMatchCutSettings } from "../types/text-match-cut";

export const MATCH_CUT_FRAME_RATE = 30;
export const MATCH_CUT_FORMATS = [
  { value: "9:16", label: "9:16", width: 1080, height: 1920 },
  { value: "1:1", label: "1:1", width: 1080, height: 1080 },
  { value: "16:9", label: "16:9", width: 1920, height: 1080 },
] as const;

export const MATCH_CUT_STYLES = [
  { value: "newspaper", label: "Zeitung", font: "Times New Roman", paper: "#eee9de", ink: "#24221f" },
  { value: "typewriter", label: "Schreibmaschine", font: "Courier New", paper: "#f1ede4", ink: "#302d28" },
  { value: "editorial", label: "Magazin", font: "Arial", paper: "#f4f3ee", ink: "#202220" },
] as const;

export const textMatchCutSchema = z.object({
  text: z.string().trim().min(1, "Gib ein Wort oder eine Phrase ein.").refine((text) => matchCutTextLength(text) <= MAX_MATCH_CUT_CHARACTERS, "Verwende höchstens 48 Zeichen.")
    .refine((text) => !/[\r\n\u0000-\u001f]/.test(text), "Verwende eine einzelne Textzeile."),
  format: z.enum(["9:16", "1:1", "16:9"]),
  style: z.enum(["newspaper", "typewriter", "editorial"]),
  duration: z.coerce.number().int().min(1, "Die Dauer muss zwischen 1 und 5 Sekunden liegen.").max(5, "Die Dauer muss zwischen 1 und 5 Sekunden liegen."),
  cutsPerSecond: z.coerce.number().int().min(3, "Wähle 3 bis 12 Schnitte pro Sekunde.").max(12, "Wähle 3 bis 12 Schnitte pro Sekunde."),
  highlight: z.enum(["#f4d84a", "#f0a075", "#a9c9aa"]),
});

export const DEFAULT_MATCH_CUT_SETTINGS: TextMatchCutSettings = {
  text: "Perspektive", format: "9:16", style: "newspaper", duration: 3, cutsPerSecond: 8, highlight: "#f4d84a",
};
