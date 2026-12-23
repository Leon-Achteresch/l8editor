import { expect, it } from "vitest";
import { expressionErrorText } from "./expression-error";

it.each([
  ["Error: ReferenceError: wigle is not defined", "„wigle“ ist nicht bekannt. Schreibweise prüfen."],
  ["Error at line 1: SyntaxError: unexpected token '}', primary expression", "Tippfehler oder fehlende Klammer in Zeile 1."],
  ["layer has no effect 2", "layer has no effect 2"],
])("explains %s", (error, text) => {
  expect(expressionErrorText(error)).toBe(text);
});
