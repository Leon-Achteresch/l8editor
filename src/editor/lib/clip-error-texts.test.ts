import { expect, it } from "vitest";
import { editorErrorMessage } from "./editor-error-message";

it("explains clip errors in plain German and keeps the original as details", () => {
  expect(editorErrorMessage("clip.trimStart: no unlocked clip under the playhead")).toEqual({
    summary: "Unter dem Abspielkopf liegt kein bearbeitbarer Clip.", details: "clip.trimStart: no unlocked clip under the playhead",
  });
  expect(editorErrorMessage("anything else")).toEqual({ summary: "anything else", details: "" });
});
