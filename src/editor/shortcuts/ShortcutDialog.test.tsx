import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { ShortcutDialog } from "./ShortcutDialog";

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute("open", ""); } });
});

const binding = { key: "renderQueue.setOutput", command: "renderQueue.setOutput", label: "Ausgabename", scope: "Renderliste", keys: [] };
const params = { item: 1, path: "[projectBaseName]_[compName]_v[projectVersion].[fileExtension]" };

it("passes explicit version tokens unchanged through the existing command dialog only after submit", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  render(<MotionProvider><ShortcutDialog binding={binding} execute={execute} busy={false} onClose={onClose} /></MotionProvider>);
  await user.click(screen.getByRole("textbox", { name: "Parameter (JSON)" }));
  await user.paste(JSON.stringify(params));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.setOutput", params);
  expect(onClose).toHaveBeenCalledOnce();
});

it("keeps a rejected template editable and never closes as if the output were applied", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(false);
  const onClose = vi.fn();
  render(<MotionProvider><ShortcutDialog binding={binding} execute={execute} busy={false} onClose={onClose} /></MotionProvider>);
  const field = screen.getByRole("textbox", { name: "Parameter (JSON)" });
  await user.click(field);
  await user.paste(JSON.stringify(params));
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(onClose).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("Befehl konnte nicht ausgeführt werden");
  expect(field).toHaveProperty("value", JSON.stringify(params));
});


it("shows the current native version validation inside the open parameter dialog", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(false);
  render(<MotionProvider><ShortcutDialog binding={binding} execute={execute} busy={false} engineError="invalid parameters for renderQueue.setOutput: [projectVersion] requires a saved project name ending in ' N' or '_vN' (ASCII digits)" onClose={vi.fn()} /></MotionProvider>);
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("textbox", { name: "Parameter (JSON)" }));
  await user.paste(JSON.stringify(params));
  await user.click(screen.getByRole("button", { name: "Ausführen" }));
  expect(screen.getByRole("alert").textContent).toBe("Für [projectVersion] muss der gespeicherte Projektname mit „ N“ oder „_vN“ enden (nur Ziffern von 0 bis 9).");
});

it("titles the dialog with the command name without its trailing ellipsis", () => {
  render(<MotionProvider><ShortcutDialog binding={{ ...binding, label: "Umbenennen …" }} execute={vi.fn()} busy={false} onClose={vi.fn()} /></MotionProvider>);
  expect(screen.getByRole("dialog", { name: "Umbenennen" })).toBeTruthy();
});
