import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ProjectMenu } from "./project-menu";
import { ProjectMenuContext } from "./lib/project-menu-context";

it("keeps categories and actions immediately usable with reduced motion", async () => {
  vi.spyOn(window, "matchMedia").mockImplementation((query) => ({
    matches: query.includes("prefers-reduced-motion"),
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
  const user = userEvent.setup();
  const execute = vi.fn();
  render(
    <MotionProvider>
      <ProjectMenuContext
        value={[
          {
            id: "edit.undo",
            label: "Rückgängig",
            group: "Bearbeiten",
            menuGroup: "Bearbeiten",
            onSelect: execute,
          },
        ]}
      >
        <ProjectMenu onSearch={vi.fn()} />
      </ProjectMenuContext>
    </MotionProvider>,
  );
  await user.click(screen.getByRole("button", { name: "L8-Menü" }));
  await user.click(screen.getByRole("tab", { name: "Bearbeiten" }));
  await waitFor(() =>
    expect(screen.getByRole("tab", { name: "Bearbeiten" }).getAttribute("aria-selected")).toBe(
      "true",
    ),
  );
  const action = screen.getByRole("button", { name: "Rückgängig" });
  expect(action.closest(".l8-command-panel-motion")?.getAttribute("style")).toContain("opacity: 1");
  expect(action.closest(".l8-command-panel-motion")?.getAttribute("style")).not.toContain(
    "translate",
  );
  await user.click(action);
  expect(execute).toHaveBeenCalledOnce();
});
