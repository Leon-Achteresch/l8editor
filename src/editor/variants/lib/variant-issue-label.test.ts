import { expect, it } from "vitest";
import { variantIssueLabel } from "./variant-issue-label";

it("names the column and keeps unknown codes readable", () => {
  expect(variantIssueLabel({ code: "text-overflow", column: "Titel" })).toBe("Titel: Text läuft über");
  expect(variantIssueLabel({ code: "neu" })).toBe("neu");
});
