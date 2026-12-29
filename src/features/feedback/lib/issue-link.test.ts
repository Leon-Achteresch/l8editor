import { expect, it } from "vitest";
import { EMPTY_DRAFT } from "./feedback-store";
import { acceptedBody, issueBody } from "./issue-body";
import { issueLink, issueTitle, MAX_URL_LENGTH, SHORTENED_NOTE } from "./issue-link";
import type { FeedbackDraft, ReportPart } from "../types/feedback-draft";

const plain = (text: string) => text;
const bug: FeedbackDraft = { kind: "bug", title: "Timeline: Zoom springt 🎬", area: "Timeline", description: "Größe & Zoom springen.", steps: "1. Timeline öffnen\n- Zoomen\n\nLoslassen", expected: "Bleibt.", actual: "Springt." };
const parts: ReportPart[] = [
  { id: "app", text: "l8editor 1.5.0", included: true },
  { id: "system", text: "Windows 11", included: false },
  { id: "errors", text: "```\nboom\n```", included: true },
];

it("writes a complete report and leaves out what is switched off", () => {
  expect(issueBody(bug, parts, plain)).toBe([
    "### Beschreibung\nGröße & Zoom springen.",
    "### Schritte zum Nachstellen\n1. Timeline öffnen\n2. Zoomen\n3. Loslassen",
    "### Erwartet\nBleibt.",
    "### Tatsächlich\nSpringt.",
    "### Angaben\n- Art: Problem\n- Bereich: Timeline\n- App-Version: l8editor 1.5.0",
    "### Fehlermeldungen\n````text\n```\nboom\n```\n````",
  ].join("\n\n"));
});

it("asks only for the wish itself and never notifies people by accident", () => {
  const body = issueBody({ ...bug, kind: "idea", description: "Bitte wie bei @octocat" }, [], plain);
  expect(body).toContain("### Wunsch\nBitte wie bei @\u200boctocat");
  expect(body).not.toContain("Schritte");
});

it("prefills title, body and label and keeps umlauts and emoji", () => {
  const { url, shortened } = issueLink(bug, parts, plain);
  const parsed = new URL(url);
  expect(shortened).toBe(false);
  expect(parsed.origin + parsed.pathname).toBe("https://github.com/Leon-Achteresch/l8editor/issues/new");
  expect(parsed.searchParams.get("title")).toBe(bug.title);
  expect(parsed.searchParams.get("body")).toBe(issueBody(bug, parts, plain));
  expect(parsed.searchParams.get("labels")).toBe("bug");
});

it("shortens the error log before the words of the user", () => {
  const { url, shortened } = issueLink(bug, [{ id: "errors", text: "Fehler ".repeat(3_000), included: true }], plain);
  const body = new URL(url).searchParams.get("body") ?? "";
  expect(shortened).toBe(true);
  expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
  expect(body).toContain("Größe & Zoom springen.");
  expect(body.endsWith(SHORTENED_NOTE)).toBe(true);
});

it("keeps the technical details when the text of the user is too long", () => {
  const { url } = issueLink({ ...bug, description: "Größe 🎬 ".repeat(2_000) }, parts, plain);
  const body = new URL(url).searchParams.get("body") ?? "";
  expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
  expect(body).toContain("- App-Version: l8editor 1.5.0");
  expect(body).toContain("### Erwartet\nBleibt.");
});

it("stays below the size GitHub accepts", () => {
  const body = acceptedBody({ ...bug, description: "ä".repeat(90_000) }, parts, plain);
  expect(body.length).toBeLessThan(60_000);
  expect(body).toContain("- Bereich: Timeline");
});

it("cuts endless texts between characters", () => {
  const { url } = issueLink({ ...bug, title: "Ü🎬".repeat(500), description: "🎬ä".repeat(20_000) }, parts, plain);
  const parsed = new URL(url);
  expect(url.length).toBeLessThanOrEqual(MAX_URL_LENGTH);
  expect(url).not.toContain("%EF%BF%BD");
  expect(parsed.searchParams.get("body")).toContain("🎬ä🎬ä");
});

it("takes the title from the first sentence when none is given", () => {
  expect(issueTitle({ ...EMPTY_DRAFT, description: "Der Export bricht ab. Immer wieder." }, plain)).toBe("Der Export bricht ab");
  expect(Array.from(issueTitle({ ...EMPTY_DRAFT, description: "wort ".repeat(100) }, plain)).length).toBeLessThanOrEqual(82);
});
