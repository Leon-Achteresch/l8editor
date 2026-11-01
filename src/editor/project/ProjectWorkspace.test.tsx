import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectWorkspace } from "./ProjectWorkspace";

const project = { path: null, dirty: false, time: 0, selectedLayers: [], items: [
  { id: 1, name: "Precomps", type: "Folder", parent: null },
  { id: 2, name: "Lower Third", type: "Composition", parent: 1, size: [640, 360] as [number, number], frameRate: 30 },
  { id: 3, name: "Intro", type: "Composition", parent: null },
] };

it("opens folders, previews item details and opens compositions with Enter", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  expect(screen.queryByRole("button", { name: /Lower Third/ })).toBeNull();
  await user.click(screen.getByRole("button", { name: /Precomps/ }));
  const item = screen.getByRole("button", { name: /Lower Third/ });
  await user.click(item);
  expect(screen.getByText("640 × 360 · 30 fps")).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  fireEvent.keyDown(item, { key: "Enter" });
  expect(execute).toHaveBeenCalledExactlyOnceWith("comp.open", { comp: 2 });
});

it("finds compositions inside collapsed folders and supports double click", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  await user.type(screen.getByRole("searchbox", { name: "Projekt durchsuchen" }), "lower");
  expect(screen.queryByRole("button", { name: /Intro/ })).toBeNull();
  await user.dblClick(screen.getByRole("button", { name: /Lower Third/ }));
  expect(execute).toHaveBeenCalledWith("comp.open", { comp: 2 });
});

it("keeps file import and layer creation available from the project actions tab", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<QueryClientProvider client={new QueryClient()}><ProjectWorkspace project={project} active busy={false} execute={execute} /></QueryClientProvider>);
  await user.click(screen.getByRole("button", { name: "Importieren …" }));
  await user.type(screen.getByRole("textbox", { name: "Dateipfad" }), "/tmp/video.mov");
  await user.click(screen.getByRole("button", { name: "Medium importieren" }));
  expect(execute).toHaveBeenCalledWith("file.import", { paths: ["/tmp/video.mov"], addToComp: true });
  await user.click(screen.getByRole("button", { name: "Text" }));
  expect(execute).toHaveBeenCalledWith("layer.newText", { text: "Motion starts here.", size: 80 });
});
