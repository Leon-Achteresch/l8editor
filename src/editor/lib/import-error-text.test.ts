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
