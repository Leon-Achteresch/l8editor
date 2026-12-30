import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { AiMarkdown } from "./AiMarkdown";

it("shows a table as a table and never as pipes and dashes", () => {
  render(<AiMarkdown text={"| Zeit | Bild |\n|---|---|\n| 0–4 s | Titel |\n| 4–8 s | Logo |"} />);
  const table = within(screen.getByRole("region", { name: "Tabelle" })).getByRole("table");
  expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Zeit", "Bild"]);
  expect(within(table).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["0–4 s", "Titel", "4–8 s", "Logo"]);
  expect(table.textContent).not.toMatch(/[|-]{2}/);
});
