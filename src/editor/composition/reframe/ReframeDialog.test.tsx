import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ReframeDialog } from "./ReframeDialog";
import type { EditorToolProps } from "../../tools/types/editor-tool";

const execute = vi.fn();
const onClose = vi.fn();
beforeEach(() => { execute.mockReset().mockResolvedValue(true); onClose.mockReset(); });

function setup(width: number, height: number) {
  const comp: EditorToolProps["comp"] = { id: 4, name: "Film", width, height, duration: 10, frameRate: 30, layers: [] };
  const project: EditorToolProps["project"] = { path: null, dirty: false, time: 0, selectedLayers: [], items: [] };
  render(<ReframeDialog comp={comp} project={project} busy={false} execute={execute} onClose={onClose} />);
  return userEvent.setup();
}

it("offers every format except the current one and creates the chosen ones", async () => {
  const user = setup(1920, 1080);
  expect(screen.queryByRole("button", { name: /16:9/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: /^1:1/ }));
  await user.click(screen.getByRole("button", { name: "2 Formate erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.reframe", { comp: 4, formats: ["9:16", "1:1"], fill: "crop", focus: 0.5 });
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
});

it("needs a format and reports a failure", async () => {
  execute.mockResolvedValue(false);
  const user = setup(1080, 1920);
  const first = screen.getByRole("button", { name: /^4:5/ });
  await user.click(first);
  expect(screen.getByRole("button", { name: "Format erstellen" })).toHaveProperty("disabled", true);
  await user.click(first);
  await user.click(screen.getByRole("button", { name: "Format erstellen" }));
  expect((await screen.findByRole("alert")).textContent).toBe("Die neuen Formate konnten nicht erstellt werden.");
});
