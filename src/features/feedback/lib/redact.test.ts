import { expect, it } from "vitest";
import { createRedactor } from "./redact";

it("removes project names, texts and the user name but keeps everyday words", () => {
  const redact = createRedactor({ userName: "erika", privateWords: ["Hochzeit Meier", "Anna & Ben", "Titel 1", "Hintergrund", "Timeline", "Ja", "Preis (neu)?"] });
  expect(redact("Hochzeit Meier.mp4: Anna & Ben fehlt im Titel 1 der Timeline")).toBe("[Projektinhalt].mp4: [Projektinhalt] fehlt im Titel 1 der Timeline");
  expect(redact("Ordner von Erika, Preis (neu)? Ja")).toBe("Ordner von [Name], [Projektinhalt] Ja");
  expect(redact("hochzeit meier und HOCHZEIT MEIER")).toBe("[Projektinhalt] und [Projektinhalt]");
  expect(redact("Hochzeit Meiers Erikas")).toBe("Hochzeit Meiers Erikas");
});

it("removes names that paths would cut apart, and phone numbers, but keeps counts", () => {
  const redact = createRedactor({ userName: "max.meier", privateWords: ["J.Meier Hochzeit", "0171 2345678", "Projekt 4711220815", "2024", "Position", "Deckkraft"] });
  expect(redact("C:\\Users\\max.meier\\J.Meier Hochzeit.mp4, Tel. 0171 2345678 von 2024")).toBe("[Pfad].mp4, Tel. [Projektinhalt] von 2024");
  expect(redact("Projekt 4711220815, max.meier@film-meier.de")).toBe("[Projektinhalt], [E-Mail]");
  expect(redact("Position und Deckkraft springen")).toBe("Position und Deckkraft springen");
});

it("prefers the longest name and survives special characters and many names", () => {
  const redact = createRedactor({ userName: null, privateWords: ["Sommer", "Sommerfest 2026", "a.*b(c", ...Array.from({ length: 5_000 }, (_, index) => `Szene Kunde ${index}`)] });
  expect(redact("Sommerfest 2026 im Sommer a.*b(c Szene Kunde 4999")).toBe("[Projektinhalt] im [Projektinhalt] [Projektinhalt] [Projektinhalt]");
});

it("removes capitalized names from texts with a dotted capital I and keeps the rest", () => {
  const redact = createRedactor({ userName: "Erika", privateWords: ["Hochzeit Meier"] });
  expect(redact("İİ Größe: Hochzeit Meier von Erika, İzmir BLEIBT")).toBe("İİ Größe: [Projektinhalt] von [Name], İzmir BLEIBT");
});

it("removes names that contain a dotted capital I themselves", () => {
  const redact = createRedactor({ userName: "İbrahim", privateWords: ["Düğün İSTANBUL"] });
  expect(redact("Düğün İstanbul.mp4 von İBRAHİM, Ton FEHLT")).toBe("[Projektinhalt].mp4 von [Name], Ton FEHLT");
});

it("removes names with a final sigma before a file extension", () => {
  const redact = createRedactor({ userName: null, privateWords: ["ΛΕΩΣ"] });
  expect(redact("ΛΕΩΣ.mp4, λεως und ΛΕΩΣ")).toBe("[Projektinhalt].mp4, [Projektinhalt] und [Projektinhalt]");
});

it("does not treat shared account names as personal", () => {
  expect(createRedactor({ userName: "Admin", privateWords: [] })("Der Admin sagt nein")).toBe("Der Admin sagt nein");
});
