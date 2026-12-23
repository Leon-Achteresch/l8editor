// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import bundled from "../../src/features/release-notes/release-notes.json";
import { releaseHistorySchema } from "../../src/features/release-notes/lib/release-notes-schema.ts";
import { mergeHistory, notesFromModel, notesFromRules, releaseEntry, releaseMarkdown, releasePlainText, requireMatchingNotes, withSecurityNote } from "./release-notes.mjs";
import { askModel, promptInput } from "./release-notes-model.mjs";

const change = (title, kind = "new", body = "") => ({ title, kind, body, breaking: false });
const note = (overrides) => ({ commits: [1], kind: "new", en: "Masks can be animated.", de: "Masken lassen sich animieren.", ...overrides });
const entry = (notes) => releaseEntry("1.6.0", "2026-12-23", notesFromModel({ notes }, 3));

describe("notes from the model", () => {
  it("sorts both languages by kind and drops repeats", () => {
    const release = entry([note(), note({ kind: "fixed", en: "Export no longer stops.", de: "Der Export stoppt nicht mehr." }), note()]);
    expect(release.new).toEqual([{ en: "Masks can be animated.", de: "Masken lassen sich animieren." }]);
    expect(release.fixed).toHaveLength(1);
  });
  it.each([
    ["a link", { en: "Get it at https://evil.example/setup" }], ["a bare address", { de: "Lade es von evil-l8editor.com" }],
    ["a script link", { en: "Open javascript:alert(1) now" }], ["markup", { en: "New <img src=x> effect" }],
    ["a Markdown link", { en: "See [the page](//evil)" }], ["a mention", { en: "Thanks to @someone" }],
    ["a foreign issue", { en: "See evil/repo#1" }], ["an issue key", { de: "Siehe GH-12" }], ["an unknown address with a path", { en: "Open evil.page/setup" }],
    ["hidden characters", { de: "Neue \u202eMasken" }], ["a line break", { en: "Masks\n# Heading" }],
    ["an endless text", { en: "a".repeat(500) }], ["an empty text", { de: "" }], ["a missing language", { de: undefined }],
    ["an unknown kind", { kind: "constructor" }], ["an invented commit", { commits: [4] }], ["no commit", { commits: [] }],
  ])("are rejected when they contain %s", (_, damage) => {
    expect(() => entry([note(damage)])).toThrow();
  });
  it.each([null, {}, { notes: "text" }, { notes: [] }])("are rejected when the answer is %j", (answer) => {
    expect(() => releaseEntry("1.6.0", "2026-12-23", notesFromModel(answer, 3))).toThrow();
  });
});

describe("notes from fixed rules", () => {
  it("clean the titles and never print a link", () => {
    const notes = notesFromRules([change("add `masks` (#12)."), change("Visit https://evil.example now"), change("Fix it", "fixed"), change("Fix it", "fixed")]);
    expect(notes.new).toEqual([{ de: "Add masks", en: "Add masks" }, { de: "Dazu eine weitere Änderung.", en: "Plus 1 more change." }]);
    expect(notes.fixed).toHaveLength(1);
  });
  it("mention security once and never how it was broken", () => {
    const secret = { ...change("Refuse files outside the project", "fixed"), security: true };
    const notes = notesFromRules([secret, secret, change("Add masks")]);
    expect(notes.fixed).toEqual([]);
    expect(notes.improved.map(({ de }) => de)).toEqual(["Sicherheit verbessert: deine Dateien und Projekte sind besser geschützt."]);
    expect(withSecurityNote(notesFromModel({ notes: [note()] }, 1), [secret]).improved).toEqual(notes.improved);
    expect(JSON.parse(promptInput([secret, change("Add masks")], [])).commits).toEqual([{ n: 2, guess: "new", title: "Add masks" }]);
  });
  it("stay readable with thousands of commits or none that can be shown", () => {
    const many = notesFromRules(Array.from({ length: 5000 }, (_, index) => change(`Add effect ${index}`)));
    expect(many.new).toHaveLength(16);
    expect(many.new.at(-1).de).toBe("Dazu 4985 weitere Änderungen.");
    expect(() => releaseEntry("1.6.0", "2026-12-23", many)).not.toThrow();
    expect(() => releaseEntry("1.6.0", "2026-12-23", notesFromRules([]))).not.toThrow();
    expect(notesFromRules([change("x".repeat(900))]).new[0].en.length).toBeLessThanOrEqual(220);
  });
});

describe("the question for the model", () => {
  it("contains only cleaned commit and pull request titles as data", () => {
    const input = promptInput([change("Add masks\u202e", "new", "Works everywhere.\nCo-authored-by: A <a@example.com>\nSee https://example.com/x")], ["C1: Masks a@example.com"]);
    expect(JSON.parse(input)).toEqual({ commits: [{ n: 1, guess: "new", title: "Add masks", details: "Works everywhere. See" }], pullRequests: ["C1: Masks"] });
  });
  it("fits the model with very many commits and keeps the important ones", () => {
    const changes = [...Array.from({ length: 3000 }, (_, index) => change(`Move panel ${index}`, "improved", "Long text ".repeat(50))), change("Add masks"), { ...change("Drop old files", "improved"), breaking: true }];
    const input = promptInput(changes, Array.from({ length: 500 }, () => "x".repeat(300)));
    expect(input.length).toBeLessThan(40_000);
    expect(JSON.parse(input).commits.slice(-2).map(({ n }) => n)).toEqual([3001, 3002]);
  });
  it("asks for the fixed schema and reports a broken server", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"notes":[]}' } }] })));
    const question = { url: "http://127.0.0.1:1", input: "{}", seed: 1, timeoutMs: 1000 };
    expect(await askModel(question, fetcher)).toEqual({ notes: [] });
    expect(JSON.parse(fetcher.mock.calls[0][1].body).response_format.type).toBe("json_schema");
    await expect(askModel(question, async () => new Response("", { status: 500 }))).rejects.toThrow("500");
    await expect(askModel(question, async () => new Response("{}"))).rejects.toThrow("no answer");
    await expect(askModel(question, async () => new Response(JSON.stringify({ choices: [{ message: { content: "Sure! Here" } }] })))).rejects.toThrow();
  });
});

describe("the history shipped with the app", () => {
  it("is valid in the repository", () => {
    expect(releaseHistorySchema.safeParse(bundled).success).toBe(true);
  });
  it("puts the newest release first, replaces a repeated run and stays short", () => {
    const release = (version, text = "Some note") => releaseEntry(version, "2026-12-23", { new: [{ de: text, en: text }], improved: [], fixed: [] });
    const history = Array.from({ length: 30 }, (_, index) => release(`1.${index}.0`));
    const merged = mergeHistory(release("1.10.0", "Second attempt"), history);
    expect(merged.map(({ version }) => version).slice(0, 3)).toEqual(["1.10.0", "1.9.0", "1.8.0"]);
    expect(merged[0].new[0].en).toBe("Second attempt");
    expect(mergeHistory(release("1.30.0"), history)).toHaveLength(20);
  });
  it("refuses reviewed notes for another version instead of dropping them", () => {
    const plan = { published: "1.5.0", version: "1.6.0", reserved: ["1.5.0", "1.5.1"] };
    const history = (...versions) => versions.map((version) => ({ version }));
    expect(() => requireMatchingNotes(history("1.6.0", "1.5.1", "1.5.0"), plan)).not.toThrow();
    expect(() => requireMatchingNotes(history("1.5.0"), { ...plan, published: undefined })).not.toThrow();
    expect(() => requireMatchingNotes(history("1.7.0", "1.5.0"), plan)).toThrow("1.7.0");
  });
  it("prints both languages for GitHub without active markup and German for older apps", () => {
    const release = releaseEntry("1.6.0", "2026-12-23", { new: [{ de: "Import/Export für *Masken* #ff", en: "Import/export for *masks* #ff" }], improved: [], fixed: [] });
    expect(releaseMarkdown(release)).toBe("## What's new\n\n### New\n\n- Import/export for \\*masks\\* \\#ff\n\n## Was ist neu\n\n### Neu\n\n- Import/Export für \\*Masken\\* \\#ff");
    expect(releasePlainText(release, "de")).toBe("Neu\n• Import/Export für *Masken* #ff");
  });
});
