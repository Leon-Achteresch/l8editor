import { expect, it } from "vitest";
import { editorErrorMessage } from "./editor-error-message";

it("names unreadable files in German and keeps the original lines as details", () => {
  const details = "D:\\Bilder\\notiz.txt: unsupported media: notiz.txt: unrecognised format\n/home/kaputt.mp4: unsupported media: kaputt.mp4: unrecognised format";
  expect(editorErrorMessage(`Nicht alle Dateien konnten importiert werden:\n${details}`)).toEqual({
    summary: "Nicht alle Dateien konnten importiert werden: notiz.txt, kaputt.mp4. Das Format wird nicht unterstützt oder die Datei ist beschädigt.", details,
  });
});

it("counts further files and gives no format reason for other causes", () => {
  const { summary } = editorErrorMessage("Nicht alle Dateien konnten importiert werden:\n/tmp/clip.png: I/O error\nWeitere Fehler: 2");
  expect(summary).toBe("Nicht alle Dateien konnten importiert werden: clip.png und 2 weitere.");
  expect(editorErrorMessage("Andere Meldung:\nDetail").summary).toBe("Andere Meldung:");
});

it("keeps the general message when a line names no file and claims no reason for files it did not see", () => {
  const heading = "Nicht alle Dateien konnten importiert werden:";
  expect(editorErrorMessage(`${heading}\nlayer style ignored: Bevel`).summary).toBe(heading);
  expect(editorErrorMessage(`${heading}\n/a.txt: unsupported media: a.txt\nWeitere Fehler: 1`).summary).toBe(`${heading} a.txt und 1 weitere.`);
  expect(editorErrorMessage("nothing to undo").summary).toBe("Es gibt nichts rückgängig zu machen.");
});
