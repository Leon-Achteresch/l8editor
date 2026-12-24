import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ProjectProxyMenu } from "./ProjectProxyMenu";
import type { ProjectItem } from "../types/project-workspace";

const mocks = vi.hoisted(() => ({ engineCall: vi.fn(), open: vi.fn(), confirmReplacement: vi.fn() }));
vi.mock("../../export/lib/confirm-replacement", () => ({ confirmReplacement: mocks.confirmReplacement }));
vi.mock("../../lib/engine", () => ({ engineCall: mocks.engineCall }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: mocks.open }));

const queueItem = (status: unknown) => ({ id: 9, compName: "Main", status, statusLabel: "", outputPath: "/out/Main_proxy.mov", renderSettingsSummary: "", outputModuleSummary: "" });
let renderQueue: unknown;

beforeEach(() => {
  mocks.open.mockReset();
  mocks.engineCall.mockReset();
  mocks.confirmReplacement.mockReset().mockResolvedValue(true);
  renderQueue = { items: [queueItem("Rendering")], rendering: true, progress: { current: 9, done: 5, total: 10, elapsed: 1, remaining: 1 } };
  mocks.engineCall.mockImplementation((command: string) => {
    if (command === "file.createProxy") return Promise.resolve({ item: 9, comp: 3, kind: "movie", output: "/out/Main_proxy.mov", time: 0 });
    if (command === "renderQueue.list") return Promise.resolve(renderQueue);
    return Promise.reject(new Error(command));
  });
});

function setup(item: ProjectItem) {
  const execute = vi.fn().mockResolvedValue(true);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><ProjectProxyMenu item={item} busy={false} execute={execute} /></QueryClientProvider>);
  return { user: userEvent.setup(), execute };
}

async function choose(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole("button", { name: "Proxy" }));
  await user.click(await screen.findByRole("menuitem", { name: label }));
}

it("creates a composition proxy, shows its progress and refreshes the project when done", async () => {
  const { user, execute } = setup({ id: 3, name: "Main", type: "Composition" });
  await choose(user, "Proxy erstellen");
  expect(mocks.engineCall).toHaveBeenCalledWith("file.createProxy", { comp: 3, kind: "movie" });
  expect(execute).toHaveBeenCalledWith("renderQueue.render", { wait: false });
  expect((await screen.findByRole("status")).textContent).toBe("Proxy wird erstellt · 50 %");
  renderQueue = { items: [queueItem("Done")], rendering: false, progress: null };
  await vi.waitFor(() => expect(execute).toHaveBeenCalledWith("project.summary"), { timeout: 2000 });
  await vi.waitFor(() => expect(screen.queryByRole("status")).toBeNull());
});

it("takes the proxy off the render list when the user keeps the files the list would replace", async () => {
  mocks.confirmReplacement.mockResolvedValue(false);
  const { user, execute } = setup({ id: 3, name: "Main", type: "Composition" });
  await choose(user, "Proxy erstellen");
  await vi.waitFor(() => expect(execute).toHaveBeenCalledExactlyOnceWith("renderQueue.remove", { item: 9 }));
  expect(screen.queryByRole("status")).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("reports a proxy render that cannot write its file", async () => {
  renderQueue = { items: [queueItem({ Failed: "cannot write /locked/Main_proxy.mov: permission denied" })], rendering: false, progress: null };
  const { user } = setup({ id: 3, name: "Main", type: "Composition" });
  await choose(user, "Proxy erstellen");
  expect((await screen.findByRole("alert")).textContent).toBe("Proxy fehlgeschlagen: cannot write /locked/Main_proxy.mov: permission denied");
});

it("attaches a chosen file as the proxy of footage", async () => {
  mocks.open.mockResolvedValue("/media/clip_small.mov");
  const { user, execute } = setup({ id: 4, name: "clip.mov", type: "Video" });
  expect(screen.queryByRole("menuitem", { name: "Proxy erstellen" })).toBeNull();
  await choose(user, "Proxy-Datei wählen …");
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.setProxy", { item: 4, path: "/media/clip_small.mov" });
});

it("switches between proxy and original and removes the proxy", async () => {
  const { user, execute } = setup({ id: 4, name: "clip.mov", type: "Video", proxy: { enabled: true } });
  await choose(user, "Original verwenden");
  expect(execute).toHaveBeenLastCalledWith("file.useProxy", { item: 4, on: false });
  await choose(user, "Proxy entfernen");
  expect(execute).toHaveBeenLastCalledWith("file.setProxyNone", { item: 4 });
  await user.click(screen.getByRole("button", { name: "Proxy" }));
  expect(screen.getByText("Export nutzt immer das Original.")).toBeTruthy();
});
