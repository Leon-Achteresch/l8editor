import { expect, it } from "vitest";
import { editorErrorMessage } from "./editor-error-message";

it.each([
  ["cannot write D:\\Film.ecproj: Zugriff verweigert (os error 5)", "schreibgeschützt"],
  ["cannot write /media/Film.ecproj: Permission denied (os error 13)", "schreibgeschützt"],
  ["cannot write E:\\Film.ecproj: Das System kann den angegebenen Pfad nicht finden. (os error 3)", "nicht erreichbar"],
  ["cannot write E:\\Film.ecproj: Es steht nicht genug Speicherplatz auf dem Datenträger zur Verfügung. (os error 112)", "voll"],
])("explains why %s failed", (error, reason) => {
  const { summary, details } = editorErrorMessage(error);
  expect(summary).toMatch(/^Datei konnte nicht gespeichert werden\. /);
  expect(summary).toContain(reason);
  expect(details).toBe(error);
});

it("keeps the short text for unknown write failures", () => {
  expect(editorErrorMessage("cannot write /media/Film.ecproj: Input/output error (os error 5)").summary).toBe("Datei konnte nicht gespeichert werden.");
});
