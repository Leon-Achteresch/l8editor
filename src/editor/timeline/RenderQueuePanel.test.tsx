import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect, it, vi } from "vitest";
import { RenderQueuePanel } from "./RenderQueuePanel";
import { engineCall } from "../lib/engine";
import { confirmReplacement } from "../export/lib/confirm-replacement";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));
vi.mock("../export/lib/confirm-replacement", () => ({ confirmReplacement: vi.fn().mockResolvedValue(true) }));

it("queues a composition at the given destination and renders the queue", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  const empty = { items: [], rendering: false };
  const queued = { items: [{ id: 4, compName: "Intro", statusLabel: "Queued", outputPath: "/tmp/intro.mp4", renderSettingsSummary: "Best Settings", outputModuleSummary: "H.264" }], rendering: false };
  vi.mocked(engineCall).mockResolvedValueOnce(empty).mockResolvedValue(queued);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  await screen.findByText("Keine Komposition in der Renderliste.");
  expect(screen.getByRole("checkbox", { name: "Alle Renderaufträge auswählen" })).toHaveProperty("disabled", true);
  await user.type(screen.getByRole("textbox", { name: "Render-Ausgabepfad" }), "/tmp/intro.mp4");
  await user.click(screen.getByRole("button", { name: "Zur Renderliste" }));
  expect(execute).toHaveBeenCalledWith("renderQueue.add", { comp: 1, output: "/tmp/intro.mp4" });
  await screen.findByRole("cell", { name: "Intro" });
  expect(screen.getByRole("textbox", { name: "Render-Ausgabepfad" })).toHaveProperty("value", "");
  await user.click(screen.getByRole("button", { name: "Rendern" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("renderQueue.render", { wait: false }));
});


it("accepts only one queue addition while the command is still pending", async () => {
  let finish: (success: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  const field = await screen.findByRole("textbox", { name: "Render-Ausgabepfad" });
  await userEvent.type(field, "/tmp/intro.mp4");
  const form = field.closest("form");
  expect(form).not.toBeNull();
  if (!form) return;
  fireEvent.submit(form); fireEvent.submit(form);
  expect(execute).toHaveBeenCalledOnce();
  await act(async () => { finish(true); });
  client.clear();
});

it("explains reserved output names and allows adding the corrected path", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient();
  const comp = { id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] };
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={comp} busy={false} execute={execute} /></QueryClientProvider>);
  const input = screen.getByRole("textbox", { name: "Render-Ausgabepfad" });
  const add = screen.getByRole("button", { name: "Zur Renderliste" });
  fireEvent.change(input, { target: { value: "C:\\Exports\\con.mov" } });
  expect(input.getAttribute("aria-describedby")).toBe(screen.getByRole("alert").id);
  expect(add).toHaveProperty("disabled", true);
  await userEvent.click(add);
  expect(execute).not.toHaveBeenCalled();
  fireEvent.change(input, { target: { value: "C:\\Exports\\concert.mov" } });
  expect(screen.queryByRole("alert")).toBeNull();
  await userEvent.click(add);
  expect(execute).toHaveBeenCalledWith("renderQueue.add", { comp: 1, output: "C:\\Exports\\concert.mov" });
});

it.each(["Failed", "UserStopped"])("retries a %s item and removes it through its row menu", async (status) => {
  const execute = vi.fn().mockResolvedValue(true);
  const item = { id: 7, compName: "Intro", status: status === "Failed" ? { Failed: "Disk full" } : status, statusLabel: status, outputPath: "/tmp/intro.mp4", renderSettingsSummary: "Best", outputModuleSummary: "H.264" };
  vi.mocked(engineCall).mockResolvedValue({ items: [item], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("button", { name: "Renderauftrag Intro" }));
  await user.click(screen.getByRole("menuitem", { name: "Erneut rendern" }));
  await waitFor(() => expect(execute.mock.calls).toEqual([["renderQueue.setRender", { item: 7, render: true }], ["renderQueue.render", { wait: false }]]));
  await waitFor(() => expect(screen.getByRole("button", { name: "Renderauftrag Intro" }).hasAttribute("disabled")).toBe(false));
  await user.click(screen.getByRole("button", { name: "Renderauftrag Intro" }));
  await user.click(screen.getByRole("menuitem", { name: "Entfernen" }));
  await waitFor(() => expect(execute).toHaveBeenLastCalledWith("renderQueue.remove", { item: 7 }));
  client.clear();
});

it("shows a failed addition, releases its lock and permits retry", async () => {
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.type(screen.getByRole("textbox", { name: "Render-Ausgabepfad" }), "/tmp/intro.mp4");
  await user.click(screen.getByRole("button", { name: "Zur Renderliste" }));
  expect((await screen.findByRole("alert")).textContent).toContain("Renderaktion fehlgeschlagen");
  await user.click(screen.getByRole("button", { name: "Zur Renderliste" }));
  await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
  expect(execute).toHaveBeenCalledTimes(2);
  client.clear();
});

it("stops a running queue and disables modifications while it is rendering", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ items: [{ id: 7, compName: "Intro", status: "Rendering", statusLabel: "Rendering", outputPath: "/tmp/intro.mp4", renderSettingsSummary: "Best", outputModuleSummary: "H.264" }], rendering: true });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("button", { name: "Stoppen" }));
  await waitFor(() => expect(execute).toHaveBeenCalledWith("renderQueue.stop", {}));
  expect(screen.getByRole("textbox", { name: "Render-Ausgabepfad" }).hasAttribute("disabled")).toBe(true);
  expect(screen.getByRole("button", { name: "Renderauftrag Intro" }).hasAttribute("disabled")).toBe(true);
  client.clear();
});

it("can reload a queue after a failed initial request", async () => {
  vi.mocked(engineCall).mockRejectedValueOnce(new Error("Queue unavailable")).mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await userEvent.click(await screen.findByRole("button", { name: "Erneut laden" }));
  expect(await screen.findByText("Keine Komposition in der Renderliste.")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
  client.clear();
});

it("loads the queue only while its tab is active", async () => {
  vi.mocked(engineCall).mockReset().mockResolvedValue({ items: [], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const comp = { id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] };
  const { rerender } = render(<QueryClientProvider client={client}><RenderQueuePanel active={false} comp={comp} busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await act(async () => {});
  expect(engineCall).not.toHaveBeenCalled();
  rerender(<QueryClientProvider client={client}><RenderQueuePanel active comp={comp} busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await screen.findByText("Keine Komposition in der Renderliste.");
});

it("previews and moves only selected primary outputs without starting a render", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  vi.mocked(engineCall).mockResolvedValue({ items: [
    { id: 1, compName: "Intro", status: "Queued", statusLabel: "Queued", outputPath: "/old/intro.mp4", renderSettingsSummary: "Best", outputModuleSummary: "H.264" },
    { id: 2, compName: "Outro", status: "Queued", statusLabel: "Queued", outputPath: "/old/outro.mp4", renderSettingsSummary: "Best", outputModuleSummary: "H.264" },
  ], rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  const user = userEvent.setup();
  await user.click(await screen.findByRole("checkbox", { name: "Renderauftrag Intro auswählen" }));
  await user.type(screen.getByRole("textbox", { name: "Zielordner für gewählte Renderaufträge" }), "/delivery");
  await user.click(screen.getByText("Neue Hauptausgaben prüfen"));
  expect(screen.getByText("/delivery/intro.mp4")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: /Ausgabeziele übernehmen/ }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.setOutput", { item: 1, path: "/delivery/intro.mp4" }));
  client.clear();
});

it("reports a partial move and stops requesting later changes after failure", async () => {
  const execute = vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  vi.mocked(engineCall).mockResolvedValue({ items: [1, 2, 3].map(id => ({ id, compName: `Comp ${id}`, status: "Queued", statusLabel: "Queued", outputPath: `/old/${id}.mp4`, renderSettingsSummary: "Best", outputModuleSummary: "H.264" })), rendering: false });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  const user = userEvent.setup();
  for (const id of [1, 2, 3]) await user.click(await screen.findByRole("checkbox", { name: `Renderauftrag Comp ${id} auswählen` }));
  await user.type(screen.getByRole("textbox", { name: "Zielordner für gewählte Renderaufträge" }), "/delivery");
  await user.click(screen.getByRole("button", { name: /Ausgabeziele übernehmen/ }));
  expect((await screen.findByRole("alert")).textContent).toContain("1 von 3");
  expect(execute).toHaveBeenCalledTimes(2);
  client.clear();
});

it("selects the current queue by keyboard and keeps later additions out of the selection", async () => {
  const items = [1, 2, 3].map(id => ({
    id, compName: `Comp ${id}`, statusLabel: "Queued", outputPath: `/old/${id}.mp4`,
    renderSettingsSummary: "Best", outputModuleSummary: "H.264", extraOutputs: [], keptOutputs: [],
  }));
  const initial = { items: items.slice(0, 2), rendering: false };
  vi.mocked(engineCall).mockResolvedValue(initial);
  const client = new QueryClient();
  const execute = vi.fn().mockResolvedValue(true);
  const user = userEvent.setup();
  const comp = { id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] };
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={comp} busy={false} execute={execute} /></QueryClientProvider>);
  const first = await screen.findByRole("checkbox", { name: "Renderauftrag Comp 1 auswählen" });
  const all = screen.getByRole("checkbox", { name: "Alle Renderaufträge auswählen" });
  await user.click(first);
  expect(all).toHaveProperty("ariaChecked", "mixed");
  all.focus();
  await user.keyboard("[Space]");
  expect(all).toHaveProperty("ariaChecked", "true");
  expect(screen.getByRole("checkbox", { name: "Renderauftrag Comp 2 auswählen" })).toHaveProperty("ariaChecked", "true");
  await user.click(screen.getByRole("checkbox", { name: "Auswahl aller Renderaufträge aufheben" }));
  expect(first).toHaveProperty("ariaChecked", "false");
  await user.click(all);
  await act(async () => { client.setQueryData(["engine", "render-queue", 0], { items, rendering: false }); });
  expect(await screen.findByRole("checkbox", { name: "Renderauftrag Comp 3 auswählen" })).toHaveProperty("ariaChecked", "false");
  expect(all).toHaveProperty("ariaChecked", "mixed");
  await user.type(screen.getByRole("textbox", { name: "Zielordner für gewählte Renderaufträge" }), "/out");
  await user.click(screen.getByRole("button", { name: "Ausgabeziele übernehmen (2)" }));
  await waitFor(() => expect(all).toHaveProperty("ariaChecked", "false"));
  expect(all).toHaveProperty("ariaChecked", "false");
  expect(execute.mock.calls).toEqual([
    ["renderQueue.setOutput", { item: 1, path: "/out/1.mp4" }],
    ["renderQueue.setOutput", { item: 2, path: "/out/2.mp4" }],
  ]);
  client.clear();
});

it("pauses a waiting job and schedules it again without starting the queue", async () => {
  const item = { id: 42, compName: "Intro", statusLabel: "Queued", outputPath: "/out/intro.mp4", renderSettingsSummary: "Best", outputModuleSummary: "H.264" };
  vi.mocked(engineCall).mockImplementation(async () => ({ items: [{ ...item }], rendering: false }));
  const execute = vi.fn(async (_command: string, params?: Record<string, unknown>) => {
    item.statusLabel = params?.render ? "Queued" : "Unqueued";
    return true;
  });
  const client = new QueryClient();
  const user = userEvent.setup();
  const comp = { id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] };
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={comp} busy={false} execute={execute} /></QueryClientProvider>);
  const menu = await screen.findByRole("button", { name: "Renderauftrag Intro" });
  await user.click(menu);
  await user.click(screen.getByRole("menuitem", { name: "Pausieren" }));
  await screen.findByRole("cell", { name: "Pausiert" });
  expect(screen.getByRole("button", { name: "Rendern" })).toHaveProperty("disabled", true);
  await user.click(menu);
  const schedule = screen.getByRole("menuitem", { name: "Wieder einplanen" });
  schedule.focus();
  await user.keyboard("{Enter}");
  await screen.findByRole("cell", { name: "Wartet" });
  expect(screen.getByRole("button", { name: "Rendern" })).toHaveProperty("disabled", false);
  expect(screen.getByRole("cell", { name: "/out/intro.mp4" })).toBeTruthy();
  expect(execute.mock.calls).toEqual([
    ["renderQueue.setRender", { item: 42, render: false }],
    ["renderQueue.setRender", { item: 42, render: true }],
  ]);
});

it("renders nothing until the user agrees to replace earlier files", async () => {
  const item = { id: 4, compName: "Intro", statusLabel: "Queued", outputPath: "/tmp/intro.mp4", renderSettingsSummary: "", outputModuleSummary: "" };
  vi.mocked(engineCall).mockResolvedValue({ items: [item], rendering: false });
  vi.mocked(confirmReplacement).mockResolvedValueOnce(false);
  const execute = vi.fn().mockResolvedValue(true);
  const client = new QueryClient();
  render(<QueryClientProvider client={client}><RenderQueuePanel comp={{ id: 1, name: "Intro", width: 640, height: 360, frameRate: 30, duration: 5, layers: [] }} busy={false} execute={execute} /></QueryClientProvider>);
  await screen.findByRole("cell", { name: "Intro" });
  await userEvent.click(screen.getByRole("button", { name: "Rendern" }));
  expect(confirmReplacement).toHaveBeenCalledExactlyOnceWith({});
  expect(execute).not.toHaveBeenCalled();
  expect(screen.queryByRole("alert")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Rendern" }));
  await waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.render", { wait: false }));
  client.clear();
});
