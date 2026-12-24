import { expect, it } from "vitest";
import inventory from "../../../docs/qa/runtime-command-inventory.json";
import { commandReason } from "./clip-error-texts";
import { editorCommandActions } from "./editor-command-actions";
import { EDITOR_COMMAND_LABELS } from "./editor-command-labels";
import { editorErrorMessage } from "./editor-error-message";
import { looksEnglish } from "./english-text";

it("gives every reason of the engine in German", () => {
  const reasons = [...new Set(inventory.commands.map((command) => command.why))].filter((why) => why !== null);
  expect(reasons.length).toBeGreaterThan(30);
  for (const why of reasons) expect(looksEnglish(commandReason(why) ?? ""), why).toBe(false);
  expect(commandReason("select a layer first")).toBe("Wähle zuerst eine Ebene aus.");
  expect(commandReason("a mesh warp job is already running")).toBe("Es läuft schon eine Analyse.");
  expect(commandReason("the property has no keyframes")).toBe("Hier gibt es noch keine Keyframes.");
  expect(commandReason("no keyframes have been copied")).toBe("Kopiere zuerst Keyframes.");
  expect(commandReason("the layer has no pixels to track")).toBe("Diese Ebene hat kein Bild, das sich verfolgen lässt.");
  expect(commandReason("the project has no compositions")).toBe("Das Projekt hat noch keine Komposition.");
  expect(commandReason(null)).toBeUndefined();
  expect(commandReason("geht nur bei Text")).toBe("geht nur bei Text");
});

it("offers no command without a German name", () => {
  const commands = inventory.commands.map((command) => ({ ...command, enabled: true, why: null }));
  const offered = editorCommandActions(commands, [], false, () => {});
  expect(offered.length).toBeGreaterThan(200);
  expect(offered.filter((action) => !(action.id in EDITOR_COMMAND_LABELS) && action.reason !== "Noch nicht verfügbar").map((action) => action.id)).toEqual([]);
});

it("never leads with an unknown English engine error but keeps it as a detail", () => {
  const error = "invalid parameters for `layer.new`: the width must be positive";
  expect(editorErrorMessage(error)).toEqual({ summary: "Das hat nicht geklappt.", details: error });
  expect(editorErrorMessage(error, "Das Bild fehlt.").summary).toBe("Das Bild fehlt.");
  const german = "Datei „C:/Film is open/a.mp4“ konnte nicht gelesen werden.";
  expect(editorErrorMessage(german)).toEqual({ summary: german, details: "" });
});
