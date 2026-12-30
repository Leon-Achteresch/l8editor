import { expect, it } from "vitest";
import { netQuestion } from "./net-question";

it("asks for a connection in plain words and leaves other tools to the usual card", () => {
  expect(netQuestion("skill", { search: "motion" })).toEqual({ title: "Auf GitHub nach Skills suchen?", text: expect.stringContaining("zu „motion“. GitHub sieht dabei das Suchwort") });
  expect(netQuestion("font", { add: "Fraunces" })?.text).toContain("„Fraunces“");
  expect(netQuestion("font", null)?.title).toBe("Schriften von Google laden?");
  expect(netQuestion("command_run", { search: "motion" })).toBeNull();
});
