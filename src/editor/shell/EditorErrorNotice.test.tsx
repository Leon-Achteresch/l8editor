import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { MotionProvider } from "@/providers/motion-provider";
import { z } from "zod";
import { errorMessage, INVALID_RESPONSE_MESSAGE } from "@/lib/error-message";
import { recentErrors } from "@/features/errors/lib/error-log";
import { useFeedbackStore } from "@/features/feedback/lib/feedback-store";
import { EditorErrorNotice } from "./EditorErrorNotice";

it("keeps import details out of the initial alert and exposes them on request", async () => {
  const user = userEvent.setup();
  render(<MotionProvider><EditorErrorNotice error={"Nicht alle Dateien konnten importiert werden:\n/tmp/clip.png: I/O error"} /></MotionProvider>);
  expect(screen.getByRole("alert").textContent).toContain("Nicht alle Dateien");
  expect(screen.queryByText("/tmp/clip.png: I/O error")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByRole("region", { name: "Details" }).textContent).toBe("/tmp/clip.png: I/O error");
  await user.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.queryByRole("region", { name: "Details" })).toBeNull();
});

it.each([
  ["cannot read /tmp/clip.ecproj: permission denied", "Datei konnte nicht geöffnet werden."],
  ["invalid parameters for renderQueue.export: clip.mp4 is footage, and a render never replaces footage; choose another Output To", "Die Ausgabe würde eine Projektquelle überschreiben. Wähle einen anderen Dateinamen oder Ordner."],
  ["a render never writes one file twice; choose another Output To", "Mehrere Ausgaben verwenden dieselbe Datei. Wähle unterschiedliche Namen oder Ordner."],
  ["cannot write /tmp/clip.ecproj: disk full", "Datei konnte nicht gespeichert werden."],
  ["invalid parameters for `keys.exponentialScale`: too many keyframes: up to 1900000 would be created, one command makes at most 500000; choose a shorter range", "Das wären zu viele Keyframes auf einmal. Wähle einen kürzeren Bereich."],
  ["this frame takes too long to draw", "Dieses Bild ist zu aufwendig für die Vorschau. Nimm die letzte Änderung zurück oder vereinfache es."],
  ["not a text project file", "Diese Datei ist kein lesbares Projekt."],
  ["/tmp/clip.ecproj is not a project L8 Engine can open: invalid JSON", "Projektdatei ist beschädigt oder nicht unterstützt."],
])("explains file failures while keeping the original details available: %s", async (error, summary) => {
  render(<MotionProvider><EditorErrorNotice error={error} /></MotionProvider>);
  expect(screen.getByText(summary)).toBeTruthy();
  expect(screen.queryByText(error)).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByRole("region").textContent).toBe(error);
});

it("keeps bracketed system errors instead of reporting an unexpected format", () => {
  render(<MotionProvider><EditorErrorNotice error="[Errno 13] Permission denied" /></MotionProvider>);
  expect(screen.getByText("[Errno 13] Permission denied").tagName).toBe("P");
});

it("keeps a specific validation message directly visible without an empty disclosure", () => {
  render(<MotionProvider><EditorErrorNotice error="Breite muss mindestens 4 px betragen." /></MotionProvider>);
  expect(screen.getByText("Breite muss mindestens 4 px betragen.").tagName).toBe("P");
  expect(screen.queryByRole("button", { name: "Details" })).toBeNull();
});

it.each([
  ["a validation error", () => errorMessage(z.object({ width: z.number() }).safeParse({}).error, "")],
  ["a raw serialized validation error", () => z.object({ width: z.number() }).safeParse({}).error?.message ?? ""],
])("explains %s instead of showing a bracket", async (_, message) => {
  render(<MotionProvider><EditorErrorNotice error={message()} /></MotionProvider>);
  expect(screen.getByRole("alert").querySelector("p")?.textContent).toBe(INVALID_RESPONSE_MESSAGE);
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
  expect(screen.getByRole("region").textContent).toContain("width");
});

it("starts a report with the full error and leaves a dialog first", async () => {
  const user = userEvent.setup();
  const leave = vi.fn();
  render(<MotionProvider><EditorErrorNotice error="cannot write clip.mp4: disk full" onReport={leave} /></MotionProvider>);
  expect(recentErrors().at(-1)?.message).toBe("cannot write clip.mp4: disk full");
  await user.click(screen.getByRole("button", { name: "Problem melden" }));
  expect(leave).toHaveBeenCalledOnce();
  expect(useFeedbackStore.getState().request).toEqual({ error: "cannot write clip.mp4: disk full", withoutAi: undefined });
});
