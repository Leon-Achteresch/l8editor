import { expect, it } from "vitest";
import { redactSecrets, withoutQuotes } from "./redact-secrets";

it("removes keys, tokens and passwords in every common spelling", () => {
  const cases: [string, string][] = [
    ["Key sk-ant-api03-abcDEF123456 ging nicht", "Key [Schlüssel] ging nicht"],
    ["ghp_abcdefghijklmnop1234 und github_pat_11AAAA_bbbb", "[Schlüssel] und [Schlüssel]"],
    ["AKIAIOSFODNN7EXAMPLE", "[Schlüssel]"],
    ["Authorization: Bearer abc.def-123456", "Authorization: Bearer [Schlüssel]"],
    ["eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2ln", "[Schlüssel]"],
    ["password=hunter22 token: \"abcd1234\"", "password=[Schlüssel] token: [Schlüssel]"],
    ["password: \"mein geheimes pw\"", "password: [Schlüssel]"],
    ["Mein Passwort ist geheim123, warum?", "Mein Passwort ist [Schlüssel], warum?"],
    ["Passwort lautet: geheim123", "Passwort lautet: [Schlüssel]"],
    ["AZURE_API_KEY=0123456789abcdef0123456789abcdef", "AZURE_API_KEY=[Schlüssel]"],
    ["client_secret=abcdef access_token=ghijkl", "client_secret=[Schlüssel] access_token=[Schlüssel]"],
    ["{\"clientSecret\":\"a8Fk29dkL2mQz7\"}", "{\"clientSecret\":[Schlüssel]}"],
    ["authToken=abcdef openaiApiKey: a8Fk29dk", "authToken=[Schlüssel] openaiApiKey: [Schlüssel]"],
    ["{\\\"password\\\":\\\"geheim99\\\"}", "{\\\"password\\\":[Schlüssel]}"],
    ["Mein Key: abc123xyz9", "Mein Key: [Schlüssel]"],
    ["0123456789abcdef0123456789abcdef", "[Schlüssel]"],
    ["Lizenz 1B2C3D4E-1111-2222-3333-444455556666", "Lizenz [Schlüssel]"],
    ["-----BEGIN PRIVATE KEY-----\nMIIabc\n-----END PRIVATE KEY-----", "[Schlüssel]"],
  ];
  for (const [text, clean] of cases) expect(redactSecrets(text)).toBe(clean);
});

it("removes every kind of path but keeps known file types", () => {
  const cases: [string, string][] = [
    ["cannot read C:\\Users\\Max Müller\\Videos\\Mein Clip.mp4: denied", "cannot read [Pfad].mp4: denied"],
    ["D:/Projekte/Kunde/film.ecproj fehlt", "[Pfad].ecproj fehlt"],
    ["\"C:\\\\Kunden\\\\Meier GmbH\\\\Hochzeit\\\\clip.mp4\"", "\"[Pfad].mp4\""],
    ["C:\\Users\\max.meier", "[Pfad]"],
    ["C:\\Users\\Max Müller", "[Pfad]"],
    ["D:\\Kunde\\J.Meier Hochzeit.mp4 fehlt", "[Pfad].mp4 fehlt"],
    ["D:\\Kunde\\Meier Hochzeit.xyz fehlt", "[Pfad] fehlt"],
    ["\"D:\\Kunden\\Familie Meier\" fehlt", "\"[Pfad]\" fehlt"],
    ["„/Volumes/Kunde Meier/Film neu.mov“ fehlt", "„[Pfad].mov“ fehlt"],
    ["\\\\server\\freigabe\\bild.png", "[Pfad].png"],
    ["\\\\?\\UNC\\server\\Kunden\\Meier\\film.mp4", "[Pfad].mp4"],
    ["\\\\?\\C:\\Users\\max\\film.mp4", "[Pfad].mp4"],
    ["offen: //server/Kunden/Meier/film.mov", "offen: [Pfad].mov"],
    ["/Users/max/Movies/intro.mov nicht da", "[Pfad].mov nicht da"],
    ["(/home/max/x)", "([Pfad])"],
    ["/data/Kunden/Meier/a.png", "[Pfad].png"],
    ["Datei:/Users/max/a.png", "Datei:[Pfad].png"],
    ["~/Desktop/logo.svg", "[Pfad].svg"],
    ["file:///C:/Users/max/a.gif", "[Pfad].gif"],
    ["file:///home/max/a.gif und file:/Users/max/b.gif", "[Pfad].gif und [Pfad].gif"],
  ];
  for (const [text, clean] of cases) expect(redactSecrets(text)).toBe(clean);
});

it("removes mail addresses and private parts of links", () => {
  expect(redactSecrets("max.muster@example.com an https://user:pw@example.com/a/b?token=1#x")).toBe("[E-Mail] an https://example.com/a/b");
  expect(redactSecrets("postgres://user:geheim@localhost/db")).toBe("postgres://localhost/db");
});

it("leaves normal sentences and developer details alone", () => {
  for (const text of ["Der Zoom springt um 12:30 zurück, 50/50 und/oder 1920x1080.", "Zoom / Pan / Drehen ruckelt seit Version 1.2 sehr stark", "Export mit 24 / 25 / 30 FPS geht nicht. Datei test.mp4 fehlt", "at render (http://tauri.localhost/assets/index-Ab12.js:10:5)", "at x (http://localhost:1437/src/editor/Timeline.tsx:4:2)", "L8 Engine hat den Auftrag abgebrochen.", "Fehler in src/editor/timeline.ts:42", "Das Passwort ist falsch.", "Token ist abgelaufen", "index out of bounds: the len is 3 (src\\preview_pool.rs:88)"]) {
    expect(redactSecrets(text)).toBe(text);
  }
  expect(redactSecrets(redactSecrets("C:\\a\\b.mp4"))).toBe("[Pfad].mp4");
});

it("can drop quoted names when nobody knows whose they are", () => {
  expect(withoutQuotes("Comp 'Hochzeit Meier' failed, \"Anna\" and „Ben“ can't load, don't wait")).toBe("Comp […] failed, […] and […] can't load, don't wait");
});

it("stays fast with very long texts", () => {
  const start = performance.now();
  for (const text of ["a".repeat(40_000), "a/".repeat(20_000), "C:\\a b ".repeat(6_000), "1a-".repeat(13_000), "'".repeat(20_000), "key: ".repeat(8_000), "x@".repeat(20_000)]) withoutQuotes(redactSecrets(text));
  expect(performance.now() - start).toBeLessThan(3_000);
});

it("removes the bare file name when an error repeats it after the path", () => {
  expect(redactSecrets("C:\\Filme\\Kündigung Meier.txt: unsupported media: Kündigung Meier.txt: unrecognised format")).toBe("[Pfad].txt: unsupported media: [Pfad].txt: unrecognised format");
  expect(redactSecrets("Brief.pages fehlt („/home/erika/Brief.pages“), Musik.mp3 bleibt")).toBe("[Pfad] fehlt („[Pfad]“), Musik.mp3 bleibt");
});
