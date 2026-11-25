import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { CanvaImport } from "./CanvaImport";

const native = vi.hoisted(() => ({ tauri: true, invoke: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => native.tauri, invoke: native.invoke }));

const REDIRECT = "http://127.0.0.1:43117/canva/callback";

async function open() {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CanvaImport busy={false} execute={vi.fn()} /></QueryClientProvider>);
  await userEvent.click(screen.getByRole("button", { name: "Canva …" }));
}

beforeEach(() => { native.tauri = true; native.invoke.mockReset(); });

it("points browser users to the desktop app", async () => {
  native.tauri = false;
  await open();
  expect(screen.getByText("Canva ist in der Desktop-App verfügbar.")).toBeTruthy();
  expect(native.invoke).not.toHaveBeenCalled();
});

it("asks for the user's own Canva credentials and stores them natively", async () => {
  native.invoke.mockImplementation(async (command: string) => command === "canva_status" ? { configured: false, connected: false, redirectUri: REDIRECT } : undefined);
  await open();
  expect(await screen.findByText(REDIRECT)).toBeTruthy();
  await userEvent.type(screen.getByLabelText("Client-ID"), "id-1");
  await userEvent.type(screen.getByLabelText("Client-Secret"), "secret-1");
  await userEvent.click(screen.getByRole("button", { name: "Speichern" }));
  expect(native.invoke).toHaveBeenCalledWith("canva_configure", { clientId: "id-1", clientSecret: "secret-1" });
});

it("lists designs once connected and reports native errors", async () => {
  native.invoke.mockImplementation(async (command: string, args?: { operation?: string }) => {
    if (command === "canva_status") return { configured: true, connected: true, redirectUri: REDIRECT };
    if (args?.operation === "designs") return { items: [{ id: "d1", title: "Intro" }] };
    if (args?.operation === "export") throw "Canva ist ausgelastet. Bitte später erneut versuchen.";
    return undefined;
  });
  await open();
  expect(await screen.findByText("Intro")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "Importieren" }));
  expect((await screen.findByRole("alert")).textContent).toContain("ausgelastet");
});
