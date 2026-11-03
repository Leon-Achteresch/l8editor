import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AddonLauncher } from "./AddonLauncher";

beforeEach(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => ({ measureText: (text: string) => ({ width: text.length * 40 }) }) as unknown as CanvasRenderingContext2D);
});

it("opens the addon without editing and creates the chosen format as one batch", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  render(<AddonLauncher busy={false} execute={execute} />);
  await user.click(screen.getByRole("button", { name: "Addons" }));
  expect(screen.getByRole("dialog", { name: "Addons" })).toBeTruthy();
  expect(execute).not.toHaveBeenCalled();
  await user.clear(screen.getByRole("textbox", { name: "Wort oder Phrase" }));
  expect(screen.getByRole("button", { name: "Match Cut erstellen" }).hasAttribute("disabled")).toBe(true);
  await user.type(screen.getByRole("textbox", { name: "Wort oder Phrase" }), "Zukunft");
  await user.click(screen.getByRole("button", { name: "16:9" }));
  await user.click(screen.getByRole("button", { name: "Match Cut erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("engine.batch", expect.objectContaining({ atomic: true, steps: expect.arrayContaining([
    { command: "comp.new", params: expect.objectContaining({ name: "Match Cut · Zukunft", width: 1920, height: 1080 }) },
  ]) }));
  expect(await screen.findByRole("status")).toHaveProperty("textContent", "Komposition erstellt.");
  await user.click(screen.getByRole("button", { name: "Im Editor öffnen" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Addons" }));
});

it("reports command failures and allows retrying without a false success", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  render(<AddonLauncher busy={false} execute={execute} />);
  await user.click(screen.getByRole("button", { name: "Addons" }));
  await user.click(screen.getByRole("button", { name: "Match Cut erstellen" }));
  expect(await screen.findByRole("alert")).toHaveProperty("textContent", expect.stringContaining("konnte nicht erstellt werden"));
  expect(screen.queryByRole("status")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Match Cut erstellen" }));
  expect(await screen.findByRole("status")).toBeTruthy();
});

it("prevents duplicate submissions while generation is pending", async () => {
  const user = userEvent.setup();
  let finish: (success: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  render(<AddonLauncher busy={false} execute={execute} />);
  await user.click(screen.getByRole("button", { name: "Addons" }));
  await user.dblClick(screen.getByRole("button", { name: "Match Cut erstellen" }));
  expect(execute).toHaveBeenCalledOnce();
  expect(screen.getByRole("textbox", { name: "Wort oder Phrase" }).matches(":disabled")).toBe(true);
  finish(true);
  expect(await screen.findByRole("status")).toBeTruthy();
});

it("pastes 48 complete emoji characters without splitting or prematurely truncating them", async () => {
  const user = userEvent.setup();
  render(<AddonLauncher busy={false} execute={vi.fn().mockResolvedValue(true)} />);
  await user.click(screen.getByRole("button", { name: "Addons" }));
  const text = screen.getByRole("textbox", { name: "Wort oder Phrase" });
  await user.clear(text);
  await user.paste("🌿".repeat(48));
  expect(text).toHaveProperty("value", "🌿".repeat(48));
  expect(screen.getByRole("button", { name: "Match Cut erstellen" })).toHaveProperty("disabled", false);
});
