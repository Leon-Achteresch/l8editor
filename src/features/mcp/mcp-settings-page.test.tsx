import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { McpSettingsPage } from "./mcp-settings-page";

const runtime = vi.hoisted(() => ({ desktop: true, settings: { enabled: false, mode: "edit" }, registered: false, audit: [] as unknown[] }));
const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke, isTauri: () => runtime.desktop }));

function clients() {
  return [
    { id: "claude-desktop", name: "Claude Desktop", configPath: "/s/Claude/claude_desktop_config.json", installed: true, registered: false },
    { id: "claude-code", name: "Claude Code", configPath: "/h/.claude.json", installed: true, registered: runtime.registered },
    { id: "cursor", name: "Cursor", configPath: "/h/.cursor/mcp.json", installed: false, registered: false },
  ];
}

beforeEach(() => {
  runtime.desktop = true;
  runtime.settings = { enabled: false, mode: "edit" };
  runtime.registered = false;
  runtime.audit = [
    { time: Date.UTC(2026, 11, 11, 9, 30), tool: "set_layer_timing", tier: "edit", outcome: "ok" },
    { time: Date.UTC(2026, 11, 11, 9, 29), tool: "delete_layer", tier: "confirm", outcome: "declined" },
  ];
  invoke.mockReset();
  invoke.mockImplementation((command: string, args?: Record<string, unknown>) => {
    if (command === "mcp_settings") return Promise.resolve(runtime.settings);
    if (command === "mcp_set_settings") { runtime.settings = args?.settings as typeof runtime.settings; return Promise.resolve(); }
    if (command === "mcp_clients") return Promise.resolve(clients());
    if (command === "mcp_register_client") { runtime.registered = Boolean(args?.on); return Promise.resolve(clients()); }
    if (command === "mcp_server_command") return Promise.resolve("/Applications/l8editor.app/Contents/MacOS/l8editor --mcp");
    if (command === "mcp_audit") return Promise.resolve(runtime.audit);
    if (command === "mcp_clear_audit") { runtime.audit = []; return Promise.resolve(); }
    return Promise.reject(new Error(`unexpected ${command}`));
  });
});

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><McpSettingsPage /></QueryClientProvider>);
}

it("switches the server on and shows the chosen mode", async () => {
  const user = userEvent.setup();
  renderPage();
  const toggle = await screen.findByRole("switch", { name: "MCP-Server" });
  expect(toggle.getAttribute("aria-checked")).toBe("false");
  await user.click(toggle);
  expect(invoke).toHaveBeenCalledWith("mcp_set_settings", { settings: { enabled: true, mode: "edit" } });
  await waitFor(() => expect(screen.getByRole("switch", { name: "MCP-Server" }).getAttribute("aria-checked")).toBe("true"));
  expect(screen.getByRole("combobox", { name: "Modus" }).textContent).toContain("Bearbeiten");
});

it("adds and removes the own client entry and offers the command", async () => {
  const user = userEvent.setup();
  renderPage();
  await user.click(await screen.findByRole("button", { name: "Eintragen in Claude Code" }));
  expect(invoke).toHaveBeenCalledWith("mcp_register_client", { id: "claude-code", on: true });
  await user.click(await screen.findByRole("button", { name: "Entfernen aus Claude Code" }));
  expect(invoke).toHaveBeenCalledWith("mcp_register_client", { id: "claude-code", on: false });
  expect(await screen.findByRole("button", { name: "Eintragen in Claude Code" })).toBeTruthy();
  expect(screen.getByText("Nicht gefunden")).toBeTruthy();
  expect(screen.getByText("/Applications/l8editor.app/Contents/MacOS/l8editor --mcp")).toBeTruthy();
});

it("shows a failed client entry next to that client", async () => {
  const user = userEvent.setup();
  renderPage();
  const button = await screen.findByRole("button", { name: "Eintragen in Cursor" });
  invoke.mockImplementationOnce(() => Promise.reject("/h/.cursor/mcp.json ist kein JSON-Objekt"));
  await user.click(button);
  expect((await screen.findByRole("alert")).textContent).toBe("/h/.cursor/mcp.json ist kein JSON-Objekt");
});

it("lists audit entries and clears them", async () => {
  const user = userEvent.setup();
  renderPage();
  const list = await screen.findByRole("list", { name: "MCP-Aufrufe" });
  const items = within(list).getAllByRole("listitem");
  expect(items[0].textContent).toContain("set_layer_timing");
  expect(items[0].textContent).toContain("Ausgeführt");
  expect(items[1].textContent).toContain("Rückfrage");
  expect(items[1].textContent).toContain("Abgelehnt");
  await user.click(screen.getByRole("button", { name: "Leeren" }));
  expect(invoke).toHaveBeenCalledWith("mcp_clear_audit");
  expect(await screen.findByText("Noch keine Aufrufe.")).toBeTruthy();
});

it("explains that MCP needs the desktop app in the browser", async () => {
  runtime.desktop = false;
  renderPage();
  expect(await screen.findByText("In der Desktop-App verfügbar.")).toBeTruthy();
  expect(screen.queryByText("Clients")).toBeNull();
  expect(invoke).not.toHaveBeenCalled();
});
