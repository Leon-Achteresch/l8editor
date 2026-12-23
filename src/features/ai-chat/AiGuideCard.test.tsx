import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { useGuideStore } from "@/features/guide/lib/guide-store";
import { world } from "@/features/guide/test/world";
import { AiGuideCard } from "./AiGuideCard";
import { guideProgress, supersededBy } from "./lib/guide-card";

const guide = { title: "Titel drehen", layer: "Titel", steps: [
  { text: "Zieh den Abspielkopf auf 2 Sekunden.", anchor: "timeline.ruler", done: { kind: "time", at: 2 } },
  { text: "Klick auf Wiedergeben.", anchor: "preview.play", done: { kind: "play" } },
] };
const call = { type: "tool_use" as const, id: "call-1", name: "show_steps", input: guide };
const card = (arriving: boolean, extra = {}) => <AiGuideCard call={call} result={undefined} busy={arriving} arriving={arriving} onAnswer={vi.fn()} {...extra} />;
const observe = (changes = {}) => act(() => useGuideStore.getState().observe(world(changes)));

afterEach(() => act(() => useGuideStore.setState({ run: null, request: null, outcomes: {}, world: null })));

it("starts by itself when the answer arrives and ticks off finished steps", () => {
  const { rerender } = render(card(true));
  expect(useGuideStore.getState().request).toBeNull();
  rerender(card(false));
  expect(useGuideStore.getState().request?.id).toBe("call-1");
  observe();
  expect(screen.getAllByRole("listitem")[0].getAttribute("aria-current")).toBe("step");
  expect(guideProgress()).toContain("Schritt 1 von 2");
  expect(guideProgress()).toContain("Der Abspielkopf steht bei 0 s. Gebraucht wird 2 s.");
  observe({ time: 2 });
  expect(screen.getAllByRole("listitem")[0].textContent).toContain("(erledigt)");
  observe({ time: 2, playing: true });
  expect(screen.getByRole("button", { name: "Noch einmal zeigen" })).toBeTruthy();
  expect(supersededBy(call)).toContain("abgeschlossen");
  expect(guideProgress()).toBeNull();
});

it("does not start on its own for a stored conversation", async () => {
  render(card(false));
  expect(useGuideStore.getState().request).toBeNull();
  await userEvent.setup().click(screen.getByRole("button", { name: "Los geht’s" }));
  expect(useGuideStore.getState().request?.id).toBe("call-1");
});

it("waits for a click while the panel is only busy loading", () => {
  const { rerender } = render(card(false, { busy: true }));
  rerender(card(false));
  expect(useGuideStore.getState().request).toBeNull();
});

it("tells the model where the guide ended", async () => {
  render(card(false));
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Los geht’s" }));
  observe();
  act(() => useGuideStore.getState().stop());
  expect(supersededBy(call)).toContain("bei Schritt 1 beendet");
  expect(supersededBy({ ...call, id: "other" })).toContain("nicht abgeschlossen");
  expect(supersededBy({ ...call, name: "draft_issue" })).toContain("Nicht angelegt");
});

it("hides a refused guide and explains an unreadable one", () => {
  const refused = { type: "tool_result" as const, tool_use_id: "call-1", content: "Schritt 1", is_error: true };
  const { container, rerender } = render(card(false, { result: refused }));
  expect(container.textContent).toBe("");
  rerender(card(false, { call: { ...call, input: { title: "X", steps: [{ text: "A", anchor: "#x", done: { kind: "play" } }] } } }));
  expect(screen.getByText(/unvollständig/)).toBeTruthy();
});

it("steps back once a newer guide has taken over", async () => {
  const { rerender } = render(card(true));
  rerender(card(false));
  observe();
  act(() => useGuideStore.getState().start({ title: "Neu", steps: [{ text: "Play", anchor: "preview.play", done: { kind: "play" } }] }, "call-2"));
  observe();
  expect(useGuideStore.getState().run?.id).toBe("call-2");
  expect(screen.getByRole("button", { name: "Noch einmal zeigen" })).toBeTruthy();
  expect(supersededBy(call)).toContain("bei Schritt 1 beendet");
});
