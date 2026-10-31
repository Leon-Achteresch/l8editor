import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ProjectPanel } from "./project-panel";

it("keeps project and export destinations separate and starts rendering after queueing", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<ProjectPanel project={null} active busy={false} execute={execute} />);
  await user.type(screen.getByRole("textbox", { name: "Dateipfad" }), "/projects/study.ecproj");
  await user.type(screen.getByRole("textbox", { name: "Ausgabepfad" }), "/exports/study.mp4");
  await user.click(screen.getByRole("button", { name: "Komposition exportieren" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("renderQueue.render", { wait: true }));
  expect(execute).toHaveBeenNthCalledWith(1, "renderQueue.add", { output: "/exports/study.mp4" });
  await user.click(screen.getByRole("button", { name: "Speichern" }));
  expect(execute).toHaveBeenLastCalledWith("file.save", { path: "/projects/study.ecproj" });
});

it("does not render when adding the export fails", async () => {
  const execute = vi.fn().mockResolvedValue(false);
  const user = userEvent.setup();
  render(<ProjectPanel project={null} active busy={false} execute={execute} />);
  await user.type(screen.getByRole("textbox", { name: "Ausgabepfad" }), "/exports/study.mp4");
  await user.click(screen.getByRole("button", { name: "Komposition exportieren" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.add", { output: "/exports/study.mp4" });
});

it("filters project items and opens a matching composition", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  render(<ProjectPanel project={{ path: null, dirty: false, time: 0, selectedLayers: [], items: [
    { id: 1, name: "Intro", type: "Composition" }, { id: 2, name: "Outro", type: "Composition" },
  ] }} active busy={false} execute={execute} />);
  await user.type(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }), "intro");
  expect(screen.queryByRole("button", { name: /Outro/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: /Intro/ }));
  expect(execute).toHaveBeenCalledWith("comp.open", { comp: 1 });
  await user.clear(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }));
  expect(screen.getByRole("button", { name: /Outro/ })).toBeTruthy();
});
