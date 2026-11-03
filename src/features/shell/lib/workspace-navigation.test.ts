import { afterEach, expect, it, vi } from "vitest";
import { focusWorkspaceSection } from "./workspace-navigation";

afterEach(() => { document.body.replaceChildren(); });

it("preserves the normal Tab position of a directly focused search field", () => {
  const input = document.createElement("input"); input.setAttribute("aria-label", "Projekt durchsuchen"); document.body.append(input);
  const scroll = vi.fn(); input.scrollIntoView = scroll;
  focusWorkspaceSection("input");
  expect(document.activeElement).toBe(input);
  expect(input.tabIndex).toBe(0);
  expect(scroll).toHaveBeenCalledWith({ block: "nearest", behavior: "instant" });
});

it("makes a structural panel focusable without adding it to the Tab order", () => {
  const section = document.createElement("section"); section.className = "timeline-workspace"; section.scrollIntoView = vi.fn(); document.body.append(section);
  focusWorkspaceSection(".timeline-workspace");
  expect(document.activeElement).toBe(section); expect(section.tabIndex).toBe(-1);
});
