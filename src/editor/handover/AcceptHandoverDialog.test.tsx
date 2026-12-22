import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { AcceptHandoverDialog } from "./AcceptHandoverDialog";
import { HandoverNotice } from "./HandoverNotice";

vi.mock("@tauri-apps/api/core", () => ({ isTauri: () => true, invoke: vi.fn(), Channel: class {} }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: vi.fn() }));

const note = { from: "Anna", status: "Schnitt fertig\nTon fehlt", open: "Abspann", contact: "Ben" };
const details = { name: "Film", createdAt: 1_766_430_000, note, files: 3, bytes: 2048, missing: [], fonts: [], newer: false };
const answers: Record<string, () => unknown> = {};

beforeEach(() => {
  answers.handover_describe = () => details;
  answers.handover_accept = () => "/Büro/Film/Film.ecproj";
  answers.handover_note = () => ({ createdAt: details.createdAt, note });
  vi.mocked(open).mockReset().mockResolvedValue("/Büro");
  vi.mocked(invoke).mockReset().mockImplementation(async (command) => answers[command]?.() ?? null);
});

function show(element: React.ReactNode) {
  render(<QueryClientProvider client={new QueryClient()}><MotionProvider>{element}</MotionProvider></QueryClientProvider>);
  return userEvent.setup();
}

it("shows the note, unpacks into the chosen folder and opens the project", async () => {
  const execute = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  const user = show(<AcceptHandoverDialog path="/Post/Film.l8pack" execute={execute} onClose={onClose} />);
  expect(await screen.findByRole("heading", { name: "„Film“ annehmen" })).toBeTruthy();
  expect(screen.getByText(/^Übergeben von Anna am 22\.12\.2025/)).toBeTruthy();
  expect(screen.getByText(/Ton fehlt/)).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Zielordner wählen …" }));
  await user.click(screen.getByRole("button", { name: "Zielordner wählen …" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(invoke).toHaveBeenCalledWith("handover_accept", expect.objectContaining({ path: "/Post/Film.l8pack", folder: "/Büro" }));
  expect(execute).toHaveBeenCalledExactlyOnceWith("file.open", { path: "/Büro/Film/Film.ecproj" });
});

it("keeps the unpacked project reachable when switching projects was declined", async () => {
  const execute = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const onClose = vi.fn();
  const user = show(<AcceptHandoverDialog path="/Post/Film.l8pack" execute={execute} onClose={onClose} />);
  await user.click(await screen.findByRole("button", { name: "Zielordner wählen …" }));
  expect(await screen.findByText("Entpackt nach /Büro/Film/Film.ecproj")).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Projekt öffnen" }));
  await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
  expect(vi.mocked(invoke).mock.calls.filter(([command]) => command === "handover_accept")).toHaveLength(1);
});

it("explains a damaged package and offers nothing to accept", async () => {
  answers.handover_describe = () => { throw "Das Paket ist beschädigt."; };
  show(<AcceptHandoverDialog path="/Post/Film.l8pack" execute={vi.fn()} onClose={vi.fn()} />);
  expect((await screen.findByRole("alert")).textContent).toBe("Das Paket ist beschädigt.");
  expect(screen.queryByRole("button", { name: "Zielordner wählen …" })).toBeNull();
});

it("does nothing without a folder and after cancelling", async () => {
  const execute = vi.fn();
  vi.mocked(open).mockResolvedValueOnce(null);
  answers.handover_accept = () => null;
  const user = show(<AcceptHandoverDialog path="/Post/Film.l8pack" execute={execute} onClose={vi.fn()} />);
  const button = await screen.findByRole("button", { name: "Zielordner wählen …" });
  await waitFor(() => expect(button).toHaveProperty("disabled", false));
  await user.click(button);
  expect(invoke).not.toHaveBeenCalledWith("handover_accept", expect.anything());
  await user.click(button);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_accept", expect.anything()));
  expect(execute).not.toHaveBeenCalled();
});

it("shows who handed the open project over and can be hidden", async () => {
  const user = show(<HandoverNotice path="/Büro/Film/Film.ecproj" />);
  expect(await screen.findByText(/^Zuletzt übergeben von Anna am/)).toBeTruthy();
  const note = screen.getByRole("button", { name: "Notiz" });
  expect(note.getAttribute("aria-expanded")).toBe("false");
  await user.click(note);
  expect(note.getAttribute("aria-expanded")).toBe("true");
  expect(screen.getByText("Abspann")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Ausblenden" }));
  expect(screen.queryByRole("complementary", { name: "Übergabe" })).toBeNull();
});

it("shows no notice for projects that were never handed over", async () => {
  answers.handover_note = () => null;
  show(<HandoverNotice path="/Film.ecproj" />);
  await waitFor(() => expect(invoke).toHaveBeenCalledWith("handover_note", { project: "/Film.ecproj" }));
  expect(screen.queryByRole("complementary")).toBeNull();
});
