import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { TimelineClipTime } from "./TimelineClipTime";

const clip = { id: 7, name: "Shot", type: "Footage", in: 1, out: 5, start: 0, stretch: 100 };

function setup(overrides: Partial<typeof clip> = {}) {
  const execute = vi.fn().mockResolvedValue(true);
  render(<TimelineClipTime clip={{ ...clip, ...overrides }} comp={3} execute={execute} disabled={false} />);
  return execute;
}

it("previews the new duration and stretches the clip once on submit", async () => {
  const user = userEvent.setup();
  const execute = setup();
  const field = screen.getByRole("spinbutton", { name: "Tempo in Prozent" });
  await user.clear(field);
  await user.type(field, "200{Enter}");
  expect(screen.getByRole("status").textContent).toBe("→ 2.00 s");
  expect(execute).toHaveBeenCalledExactlyOnceWith("layer.timeStretch", { comp: 3, layers: [7], percent: 50, hold: "in" });
});

it("keeps the reverse direction when the tempo changes", async () => {
  const user = userEvent.setup();
  const execute = setup({ stretch: -100 });
  expect(screen.getByRole("button", { name: "Rückwärts" }).getAttribute("aria-pressed")).toBe("true");
  const field = screen.getByRole("spinbutton", { name: "Tempo in Prozent" });
  await user.clear(field);
  await user.type(field, "50{Enter}");
  expect(execute).toHaveBeenCalledWith("layer.timeStretch", { comp: 3, layers: [7], percent: -200, hold: "in" });
});

it("rejects a tempo of 0 % without calling the engine", async () => {
  const user = userEvent.setup();
  const execute = setup();
  const field = screen.getByRole("spinbutton", { name: "Tempo in Prozent" });
  await user.clear(field);
  await user.type(field, "0{Enter}");
  fireEvent.blur(field);
  expect(screen.getByRole("alert").textContent).toBe("Tempo über 0 % wählen.");
  expect(execute).not.toHaveBeenCalled();
});

it("reverses and freezes the selected clip with one command each", async () => {
  const user = userEvent.setup();
  const execute = setup();
  await user.click(screen.getByRole("button", { name: "Rückwärts" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Standbild an der Zeitmarke" })).toHaveProperty("disabled", false));
  await user.click(screen.getByRole("button", { name: "Standbild an der Zeitmarke" }));
  expect(execute.mock.calls).toEqual([
    ["layer.timeReverse", { comp: 3, layers: [7] }],
    ["layer.freezeFrame", { comp: 3, layers: [7] }],
  ]);
});

it("offers no freeze frame for layers without a source", () => {
  const execute = setup({ type: "Text" });
  expect(screen.getByRole("button", { name: "Standbild an der Zeitmarke" })).toHaveProperty("disabled", true);
  expect(execute).not.toHaveBeenCalled();
});

it("shows an engine rejection", async () => {
  const user = userEvent.setup();
  const execute = setup();
  execute.mockRejectedValueOnce(new Error("freezing needs a footage or composition layer"));
  await user.click(screen.getByRole("button", { name: "Standbild an der Zeitmarke" }));
  expect((await screen.findByRole("alert")).textContent).toContain("freezing needs");
});
