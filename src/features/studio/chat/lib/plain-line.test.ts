import { expect, it } from "vitest";
import { plainLine } from "./plain-line";

it.each([
  ["Szene:** „Enthüllung 1 Meer“, 3,0 s, 1920×1080", "Szene: „Enthüllung 1 Meer“, 3,0 s, 1920×1080"],
  ["---\n\n## **Fertig**\nMehr", "Fertig"],
  ["- `eroeffnung_1` liegt unter [Szenen](https://example.com)", "eroeffnung_1 liegt unter Szenen"],
  ["1. > Erst das Meer", "Erst das Meer"],
  ["-3 dB lauter, ~2 s", "-3 dB lauter, ~2 s"],
  ["***\n", ""],
])("shows %j as plain text", (markdown, plain) => expect(plainLine(markdown)).toBe(plain));
