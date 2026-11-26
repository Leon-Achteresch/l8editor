import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { engineCall } from "../lib/engine";
import { ExpressionSearchPalette } from "./ExpressionSearchPalette";
import type { ExpressionSearchProps } from "./types/expression-search";

vi.mock("../lib/engine", () => ({ engineCall: vi.fn() }));
const clients = new Array<QueryClient>();
afterEach(() => { clients.splice(0).forEach((client) => client.clear()); vi.resetAllMocks(); });
const hit = { comp: 2, compName: "Other comp", layer: 9, layerName: "Title", prop: 18, path: "effects/#2/slider", name: "Slider", enabled: false, excerpt: "time + 1 // needle" };
const response = (query: string) => ({ revision: 42, query, total: 1, matches: [hit] });

function setup(overrides: Partial<ExpressionSearchProps> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  clients.push(client);
  const props: ExpressionSearchProps = { open: true, onOpenChange: vi.fn(), projectGeneration: 1, projectPath: "/first.ecproj", revision: 10, busy: false, execute: vi.fn().mockResolvedValue(true), onReveal: vi.fn(), ...overrides };
  const view = render(<QueryClientProvider client={client}><ExpressionSearchPalette key={`${props.projectGeneration}:${props.projectPath}`} {...props} /></QueryClientProvider>);
  const input = () => screen.getByPlaceholderText("Expressiontext suchen …");
  const search = (query: string) => fireEvent.change(input(), { target: { value: query } });
  const update = (changes: Partial<ExpressionSearchProps>) => { Object.assign(props, changes); view.rerender(<QueryClientProvider client={client}><ExpressionSearchPalette key={`${props.projectGeneration}:${props.projectPath}`} {...props} /></QueryClientProvider>); };
  return { ...view, props, input, search, update };
}

it("does not query empty input and opens an exact native result via keyboard without local fuzzy filtering", async () => {
  vi.mocked(engineCall).mockImplementation(async (_command, params) => response(String(params?.query)));
  const user = userEvent.setup();
  const view = setup();
  expect(engineCall).not.toHaveBeenCalled();
  view.search("needle");
  const result = await screen.findByRole("option", { name: /Title.*effects\/#2\/slider/ });
  expect(result.textContent).toContain("Deaktiviert");
  expect(result.querySelector("code")?.textContent).toBe(hit.excerpt);
  expect(result.querySelector("code mark")).toBeNull();
  expect(screen.getByText("Other comp · #2")).toBeTruthy();
  view.input().focus();
  await user.keyboard("{ArrowDown}{Enter}");
  await waitFor(() => expect(view.props.execute).toHaveBeenCalledExactlyOnceWith("expr.reveal", { revision: 42, comp: 2, layer: 9, prop: 18, path: hit.path }));
  expect(view.props.onReveal).toHaveBeenCalledWith(hit);
  expect(view.props.onOpenChange).toHaveBeenCalledWith(false);
});

it("shows the original matched source and line for each identically named property", async () => {
  const first = { ...hit, excerpt: "…😀İ + time * 2", line: 37, matchRange: [7, 11] };
  const second = { ...hit, prop: 19, excerpt: "if (time < 4)", line: 2, matchRange: [4, 8] };
  vi.mocked(engineCall).mockResolvedValue({ ...response("TIME"), total: 2, matches: [first, second] });
  const view = setup();
  view.search("TIME");
  const [a, b] = await screen.findAllByRole("option");
  expect(a.textContent).toContain("Zeile 37");
  expect(a.querySelector("code mark")?.textContent).toBe("time");
  expect(b.querySelector("code")?.textContent).toBe("if (time < 4)");
  expect(b.querySelector("code mark")?.textContent).toBe("time");
  await userEvent.click(b);
  expect(view.props.execute).toHaveBeenCalledExactlyOnceWith("expr.reveal", { revision: 42, comp: 2, layer: 9, prop: 19, path: hit.path });
});

it("ignores older query responses and clears results immediately for empty input", async () => {
  let complete: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementation(async (_command, params) => params?.query === "old" ? new Promise((resolve) => { complete = resolve; }) : response("new"));
  const view = setup();
  view.search("old");
  await waitFor(() => expect(engineCall).toHaveBeenCalledWith("expr.search", { query: "old" }));
  view.search("new");
  await screen.findByRole("option");
  await act(async () => complete({ ...response("old"), matches: [{ ...hit, layerName: "Stale" }] }));
  expect(screen.queryByRole("option", { name: /Stale/ })).toBeNull();
  view.search(" ");
  expect(screen.queryByRole("option")).toBeNull();
  expect(engineCall).not.toHaveBeenCalledWith("expr.search", { query: "" });
});

it("searches once per typing pause and drops pending input when the palette closes", async () => {
  vi.useFakeTimers();
  try {
    vi.mocked(engineCall).mockImplementation(async (_command, params) => response(String(params?.query)));
    const view = setup();
    for (const query of ["n", "ne", "needle"]) {
      view.search(query);
      await act(() => vi.advanceTimersByTimeAsync(30));
    }
    expect(engineCall).not.toHaveBeenCalled();
    expect(screen.getByText("Expressiontexte werden durchsucht …")).toBeTruthy();
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(engineCall).toHaveBeenCalledExactlyOnceWith("expr.search", { query: "needle" });
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(screen.getByRole("option")).toBeTruthy();
    view.search("new");
    expect(screen.queryByRole("option")).toBeNull();
    view.update({ open: false });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(engineCall).toHaveBeenCalledOnce();
  } finally {
    vi.useRealTimers();
  }
});

it("discards pending data and navigation after a same-path project replacement", async () => {
  let finishSearch: (value: unknown) => void = () => {};
  vi.mocked(engineCall).mockImplementation(() => new Promise((resolve) => { finishSearch = resolve; }));
  const view = setup();
  view.search("needle");
  await waitFor(() => expect(engineCall).toHaveBeenCalled());
  view.update({ projectGeneration: 2 });
  await act(async () => finishSearch(response("needle")));
  expect(view.input()).toHaveProperty("value", "");
  expect(screen.queryByRole("option")).toBeNull();
  vi.mocked(engineCall).mockResolvedValue(response("needle"));
  let finishNavigation: (value: boolean) => void = () => {};
  vi.mocked(view.props.execute).mockImplementation(() => new Promise((resolve) => { finishNavigation = resolve; }));
  view.search("needle");
  await userEvent.click(await screen.findByRole("option"));
  view.update({ projectGeneration: 3 });
  await act(async () => finishNavigation(true));
  expect(view.props.onReveal).not.toHaveBeenCalled();
  expect(view.props.onOpenChange).not.toHaveBeenCalledWith(false);
});

it.each([
  null, { revision: 1, query: "needle", total: -1, matches: [] },
  { ...response("needle"), matches: [{ ...hit, path: "" }] }, response("wrong query"),
  { ...response("needle"), matches: [{ ...hit, matchRange: [5, 4] }] },
  { ...response("needle"), matches: [{ ...hit, matchRange: [0, 999] }] },
])("rejects malformed or mismatched responses safely: %j", async (value) => {
  vi.mocked(engineCall).mockResolvedValue(value);
  const view = setup(); view.search("needle");
  expect(await screen.findByText(/Suche fehlgeschlagen/)).toBeTruthy();
  expect(screen.queryByRole("option")).toBeNull();
  expect(view.props.execute).not.toHaveBeenCalled();
});

it("handles failures, empty responses, busy state, oversized queries and result limits", async () => {
  vi.mocked(engineCall).mockRejectedValue(new Error("Offline"));
  const view = setup(); view.search("fail");
  await screen.findByText(/Suche fehlgeschlagen/);
  vi.mocked(engineCall).mockImplementation(async (_command, params) => ({ revision: 42, query: params?.query, total: 0, matches: [] }));
  view.search("empty"); await screen.findByText("Keine passenden Expressiontexte.");
  view.search("x".repeat(257));
  expect(screen.getByText("Bitte höchstens 256 Zeichen suchen.")).toBeTruthy();
  expect(engineCall).not.toHaveBeenCalledWith("expr.search", { query: "x".repeat(257) });
  vi.mocked(engineCall).mockImplementation(async (_command, params) => ({ ...response(String(params?.query)), total: 201 }));
  view.search("limited");
  await screen.findByText("Erste 1 von 201 Fundstellen · Suche eingrenzen.");
  view.update({ busy: true }); view.search("busy");
  expect(screen.queryByRole("option")).toBeNull();
  expect(engineCall).not.toHaveBeenCalledWith("expr.search", { query: "busy" });
  vi.mocked(engineCall).mockResolvedValue({ ...response("many"), total: 201 });
  view.update({ busy: false }); view.search("many");
  expect(await screen.findByText("Erste 1 von 201 Fundstellen · Suche eingrenzen.")).toBeTruthy();
});

it("keeps the search open and reports a missing target instead of pretending navigation succeeded", async () => {
  vi.mocked(engineCall).mockResolvedValue(response("needle"));
  const view = setup({ execute: vi.fn().mockResolvedValue(false) }); view.search("needle");
  await userEvent.click(await screen.findByRole("option"));
  expect(await screen.findByText(/Fundstelle nicht mehr aktuell/)).toBeTruthy();
  expect(view.props.onReveal).not.toHaveBeenCalled();
  expect(view.props.onOpenChange).not.toHaveBeenCalledWith(false);
});

it.each(["success", "failure", "rejection"])("ignores a late %s after reopening and searching for the same text", async (outcome) => {
  vi.mocked(engineCall).mockImplementation(async (_command, params) => response(String(params?.query)));
  let finishNavigation = () => {};
  const execute = vi.fn().mockImplementationOnce(() => new Promise<boolean>((resolve, reject) => {
    finishNavigation = () => outcome === "rejection" ? reject(new Error("late response")) : resolve(outcome === "success");
  })).mockResolvedValue(true);
  const view = setup({ execute });
  view.search("needle");
  await userEvent.click(await screen.findByRole("option"));
  expect(execute).toHaveBeenCalledOnce();
  view.update({ open: false });
  view.update({ open: true });
  expect(view.input()).toHaveProperty("value", "");
  view.search("needle");
  await act(async () => finishNavigation());
  expect(view.props.onReveal).not.toHaveBeenCalled();
  expect(view.props.onOpenChange).not.toHaveBeenCalled();
  expect(screen.queryByText(/Fundstelle (konnte|nicht mehr aktuell)/)).toBeNull();
  await userEvent.click(await screen.findByRole("option"));
  expect(execute).toHaveBeenCalledTimes(2);
  expect(view.props.onReveal).toHaveBeenCalledOnce();
});

it("discards a pending reveal when a query is changed and restored without closing", async () => {
  vi.mocked(engineCall).mockImplementation(async (_command, params) => response(String(params?.query)));
  let finishNavigation: (success: boolean) => void = () => {};
  const view = setup({ execute: vi.fn(() => new Promise<boolean>((resolve) => { finishNavigation = resolve; })) });
  view.search("needle");
  await userEvent.click(await screen.findByRole("option"));
  view.search("other");
  view.search("needle");
  await act(async () => finishNavigation(true));
  expect(view.props.onReveal).not.toHaveBeenCalled();
  expect(view.props.onOpenChange).not.toHaveBeenCalled();
});
