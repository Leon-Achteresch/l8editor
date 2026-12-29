import { expect, it } from "vitest";
import { EMPTY_DRAFT } from "./feedback-store";
import { similarIssues } from "./similar-issues";

const issue = (number: number, title: string) => ({ number, title, url: `https://github.com/Leon-Achteresch/l8editor/issues/${number}`, body: "" });
const issues = [issue(1, "Timeline: Zoom springt beim Scrollen zurück"), issue(2, "Export: MP4 bricht bei 50 % ab"), issue(3, "Timeline: Spuren umbenennen"), issue(4, "Vorschau ruckelt")];

it("finds the same problem in other words and ignores unrelated ones", () => {
  const found = similarIssues({ ...EMPTY_DRAFT, title: "Zoom in der Timeline springt", area: "Timeline", description: "Beim Scrollen springt alles." }, issues);
  expect(found.map(({ number }) => number)).toEqual([1]);
});

it("works without a short title", () => {
  const found = similarIssues({ ...EMPTY_DRAFT, description: "Der Zoom springt zurück. Mehr weiß ich nicht." }, issues);
  expect(found.map(({ number }) => number)).toEqual([1]);
});

it("stays silent for empty and very short reports", () => {
  expect(similarIssues(EMPTY_DRAFT, issues)).toEqual([]);
  expect(similarIssues({ ...EMPTY_DRAFT, title: "geht nicht" }, issues)).toEqual([]);
});
