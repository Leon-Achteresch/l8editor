import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, expect, it, vi } from "vitest";
import { CompositionVariant } from "./CompositionVariant";
import { engineCall } from "../../lib/engine";
import type { CompositionVariantProps } from "./types/composition-variant";

vi.mock("../../lib/engine", () => ({ engineCall: vi.fn() }));
const tree = { root: 1, revision: 12, nodes: [
  { id: 1, name: "Master", children: [2, 4] },
  { id: 2, name: "Titles", children: [3, 4] },
  { id: 3, name: "Text", children: [] },
  { id: 4, name: "Shared background", children: [] },
] };
const base: CompositionVariantProps = { root: 1, name: "Master", generation: 1, revision: 9, busy: false, execute: async () => true };
beforeEach(() => { vi.mocked(engineCall).mockReset(); vi.mocked(engineCall).mockResolvedValue(tree); });
function setup(overrides: Partial<CompositionVariantProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { ...base, ...overrides };
  const element = (next: Partial<CompositionVariantProps>) => <QueryClientProvider client={client}><CompositionVariant {...props} {...next} /></QueryClientProvider>;
  const view = render(element({}));
  return { ...view, change: (next: Partial<CompositionVariantProps>) => view.rerender(element(next)) };
}
async function open() {
  fireEvent.click(screen.getByRole("button", { name: "Variante …" }));
  await screen.findByRole("checkbox", { name: "Titles kopieren" });
}
it("copies only the consciously selected connected subtree after separate consent", async () => {
  const user = userEvent.setup(); const execute = vi.fn().mockResolvedValue(true); setup({ execute });
  expect(engineCall).not.toHaveBeenCalled(); await open();
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("project.variantTree", { root: 1 });
  expect(screen.getByRole("checkbox", { name: "Text kopieren" })).toHaveProperty("disabled", true);
  await user.click(screen.getByRole("checkbox", { name: "Titles kopieren" }));
  await user.click(screen.getByRole("checkbox", { name: "Text kopieren" }));
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  await user.click(screen.getByRole("button", { name: "Variante erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("project.duplicate", { variant: { root: 1, subcomps: [2, 3], expectedRevision: 12, confirm: true } });
});
it("drops disconnected descendants while keeping shared nodes reachable from the root and resets consent", async () => {
  const user = userEvent.setup(); setup(); await open();
  for (const name of ["Titles", "Text", "Shared background"]) await user.click(screen.getByRole("checkbox", { name: `${name} kopieren` }));
  await user.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  await user.click(screen.getByRole("checkbox", { name: "Titles kopieren" }));
  expect(screen.getByRole("checkbox", { name: "Text kopieren" }).getAttribute("aria-checked")).toBe("false");
  expect(screen.getByRole("checkbox", { name: "Shared background kopieren" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
});
it("selects nested and shared compositions once and requires confirmation after bulk changes", async () => {
  const user = userEvent.setup();
  const execute = vi.fn().mockResolvedValue(true);
  setup({ execute });
  await open();
  await user.click(screen.getByRole("checkbox", { name: "Titles kopieren" }));
  await user.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  await user.click(screen.getByRole("button", { name: "Alle auswählen" }));
  expect(screen.getByRole("checkbox", { name: "Text kopieren" }).getAttribute("aria-checked")).toBe("true");
  expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
  expect(screen.getByText(/^4 Kopien\./)).toBeTruthy();
  await user.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  await user.click(screen.getByRole("button", { name: "Auswahl leeren" }));
  expect(screen.getByText(/^1 Kopie\./)).toBeTruthy();
  expect(screen.getByRole("checkbox", { name: "Text kopieren" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
  const selectAll = screen.getByRole("button", { name: "Alle auswählen" });
  selectAll.focus();
  await user.keyboard("{Enter}");
  expect(execute).not.toHaveBeenCalled();
  await user.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  await user.click(screen.getByRole("button", { name: "Variante erstellen" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("project.duplicate", { variant: { root: 1, subcomps: [2, 3, 4], expectedRevision: 12, confirm: true } });
});
it.each([{ children: [] }, { children: [2] }])("omits the bulk action when there is at most one subcomposition (%j)", async ({ children }) => {
  vi.mocked(engineCall).mockResolvedValueOnce({ ...tree, nodes: [
    { ...tree.nodes[0], children }, ...children.map(id => ({ id, name: "Only child", children: [] })),
  ] });
  setup();
  fireEvent.click(screen.getByRole("button", { name: "Variante …" }));
  await screen.findByRole("checkbox", { name: "Auswahl als Variante kopieren" });
  expect(screen.queryByRole("button", { name: "Alle auswählen" })).toBeNull();
});
it.each([{ generation: 2 }, { revision: 10 }, { root: 2, name: "Titles" }])("closes and forgets stale choices on context change %j", async next => {
  const view = setup(); await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "Titles kopieren" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  view.change(next);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  if (!next.root) {
    await open(); expect(screen.getByRole("checkbox", { name: "Titles kopieren" }).getAttribute("aria-checked")).toBe("false");
    expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
  }
});
it("ignores late inventory for a previous project and reports empty, loading and failed reads", async () => {
  let finish: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  const view = setup(); fireEvent.click(screen.getByRole("button", { name: "Variante …" }));
  expect(screen.getByRole("status").textContent).toContain("gelesen");
  view.change({ generation: 2 }); await act(async () => finish(tree));
  expect(screen.queryByRole("dialog")).toBeNull();
  vi.mocked(engineCall).mockRejectedValueOnce(new Error("Missing source"));
  fireEvent.click(screen.getByRole("button", { name: "Variante …" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  vi.mocked(engineCall).mockResolvedValueOnce({ ...tree, nodes: [ { ...tree.nodes[0], children: [] } ] });
  fireEvent.click(screen.getByRole("button", { name: "Erneut lesen" }));
  expect(await screen.findByText("Keine Unterkompositionen.")).toBeTruthy();
});
it.each([false, new Error("Stale revision")])("requires fresh choices and consent after failure %j", async result => {
  const execute = vi.fn(async () => { if (result instanceof Error) throw result; return result; }); setup({ execute }); await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "Titles kopieren" }));
  fireEvent.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  fireEvent.click(screen.getByRole("button", { name: "Variante erstellen" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
  expect(screen.getByRole("checkbox", { name: "Titles kopieren" }).getAttribute("aria-checked")).toBe("false");
});
it("locks synchronous double submission and ignores completion after a project change", async () => {
  let finish: (value: boolean) => void = () => {};
  const execute = vi.fn(() => new Promise<boolean>(resolve => { finish = resolve; })); const view = setup({ execute }); await open();
  fireEvent.click(screen.getByRole("checkbox", { name: "Auswahl als Variante kopieren" }));
  const form = screen.getByRole("button", { name: "Variante erstellen" }).closest("form"); if (!form) throw new Error("Missing form");
  act(() => { fireEvent.submit(form); fireEvent.submit(form); });
  expect(execute).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Abbrechen" })).toHaveProperty("disabled", true);
  view.change({ generation: 2 }); await act(async () => finish(true));
  await open(); expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
});
it("busy disables the trigger and cancelling never duplicates", async () => {
  const execute = vi.fn(); const view = setup({ execute, busy: true });
  expect(screen.getByRole("button", { name: "Variante …" })).toHaveProperty("disabled", true);
  view.change({ busy: false }); await open();
  fireEvent.click(screen.getByRole("button", { name: "Abbrechen" })); expect(execute).not.toHaveBeenCalled();
});

it.each([
  { ...tree, root: 2 },
  { ...tree, nodes: tree.nodes.map(node => node.id === 1 ? { ...node, name: "Renamed" } : node) },
  { root: 1, revision: 12 },
])("rejects incomplete or mismatched native responses before offering consent %j", async raw => {
  vi.mocked(engineCall).mockResolvedValue(raw); setup();
  fireEvent.click(screen.getByRole("button", { name: "Variante …" }));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("checkbox", { name: "Auswahl als Variante kopieren" })).toBeNull();
  expect(screen.getByRole("button", { name: "Variante erstellen" })).toHaveProperty("disabled", true);
});
