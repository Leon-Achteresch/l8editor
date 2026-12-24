import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { TimelineClipSettings } from "./TimelineClipSettings";

const clip = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };
const tracks = [{ id: "v1", name: "Video", kind: "video" as const, layers: [7] }];

it("shows the assigned track immediately and loads only compatible destinations on interaction", async () => {
  const user = userEvent.setup();
  const destinations = [
    ...tracks,
    { id: "a1", name: "Sprache", kind: "audio" as const, layers: [] },
    { id: "v2", name: "Abspann", kind: "video" as const, layers: [] },
  ];
  const onChange = vi.fn().mockResolvedValue(true);
  render(<TimelineClipSettings clip={clip} tracks={destinations} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  const trigger = screen.getByRole("combobox", { name: "Clip-Spur" });
  expect(trigger.textContent).toBe("V2 · Video");
  expect(screen.getByRole("form").querySelectorAll("option")).toHaveLength(0);
  await user.tab();
  await user.keyboard("{ArrowDown}");
  expect(screen.getAllByRole("option").map(item => item.textContent)).toEqual(["V2 · Video", "V1 · Abspann"]);
  await user.keyboard("{End}{Enter}");
  expect(trigger.textContent).toBe("V1 · Abspann");
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("v2", 0, 5);
});

it("retains a timing draft and asks for an audio track when the selected destination disappears", async () => {
  const user = userEvent.setup();
  const audio = { ...clip, audioOnly: true };
  const original = { id: "a1", name: "Sprache", kind: "audio" as const, layers: [clip.id] };
  const other = { ...original, id: "a2", name: "Musik", layers: [] };
  const onChange = vi.fn().mockResolvedValue(true);
  const props = { clip: audio, duration: 5, frameRate: 30, busy: false, onChange };
  const { rerender } = render(<TimelineClipSettings {...props} tracks={[original, other]} />);
  await user.click(screen.getByRole("combobox", { name: "Clip-Spur" }));
  await user.click(screen.getByRole("option", { name: "A2 · Musik" }));
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Anfang" }), { target: { value: "1" } });
  rerender(<TimelineClipSettings {...props} tracks={[original]} />);
  expect(screen.getByRole("combobox").textContent).toBe("Spur wählen");
  expect(screen.getByRole("status").textContent).toBe("Audiospur wählen.");
  expect(screen.getByRole("button", { name: "Übernehmen" })).toHaveProperty("disabled", true);
  fireEvent.submit(screen.getByRole("form"));
  expect(screen.getByRole("alert").textContent).toBe("Audiospur wählen.");
  expect(onChange).not.toHaveBeenCalled();
  await user.click(screen.getByRole("combobox"));
  await user.click(screen.getByRole("option", { name: "A1 · Sprache" }));
  expect(screen.queryByRole("alert")).toBeNull();
  await user.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("a1", 1, 5);
});

it("rejects unchanged or invalid track assignments and protects locked clips", () => {
  const onChange = vi.fn();
  const { rerender } = render(<TimelineClipSettings clip={clip} tracks={tracks} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  expect(screen.getByRole("button", { name: "Übernehmen" })).toHaveProperty("disabled", true);
  fireEvent.submit(screen.getByRole("form"));
  expect(onChange).not.toHaveBeenCalled();
  rerender(<TimelineClipSettings clip={{ ...clip, switches: { locked: true } }} tracks={tracks} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Anfang" }), { target: { value: "1" } });
  fireEvent.submit(screen.getByRole("form"));
  expect(onChange).not.toHaveBeenCalled();
});

it("reports failed writes, prevents concurrent submits and refreshes without replacing inputs", async () => {
  let finish: (value: boolean) => void = () => {};
  const onChange = vi.fn(() => new Promise<boolean>((resolve) => { finish = resolve; }));
  const { rerender } = render(<TimelineClipSettings clip={clip} tracks={tracks} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  const start = screen.getByRole("spinbutton", { name: "Clip-Anfang" });
  fireEvent.change(start, { target: { value: "1" } });
  fireEvent.submit(screen.getByRole("form"));
  fireEvent.submit(screen.getByRole("form"));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("v1", 1, 5);
  await act(async () => finish(false));
  expect(screen.getByRole("alert").textContent).toContain("nicht übernommen");
  expect(start).toHaveProperty("value", "1");
  rerender(<TimelineClipSettings clip={{ ...clip, in: 2 }} tracks={tracks} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  expect(screen.getByRole("spinbutton", { name: "Clip-Anfang" })).toBe(start);
  expect(start).toHaveProperty("value", "2");
});

it("stays quiet about a clip that is longer than the composition until its time is changed", () => {
  render(<TimelineClipSettings clip={{ ...clip, out: 60 }} tracks={tracks} duration={30} frameRate={30} busy={false} onChange={vi.fn()} />);
  expect(screen.queryByText(/Gültigen Zeitraum/)).toBeNull();
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Anfang" }), { target: { value: "2" } });
  expect(screen.queryByText(/Gültigen Zeitraum/)).toBeNull();
  fireEvent.change(screen.getByRole("spinbutton", { name: "Clip-Ende" }), { target: { value: "70" } });
  expect(screen.getByText(/Gültigen Zeitraum/)).toBeTruthy();
});

it("accepts an end beyond a full composition as far as the source goes", async () => {
  const onChange = vi.fn().mockResolvedValue(true);
  render(<TimelineClipSettings clip={{ ...clip, sourceEnd: 8 }} tracks={tracks} duration={5} frameRate={30} busy={false} onChange={onChange} />);
  const end = screen.getByRole("spinbutton", { name: "Clip-Ende" });
  fireEvent.change(end, { target: { value: "9" } });
  expect(screen.getByText(/Gültigen Zeitraum/)).toBeTruthy();
  fireEvent.change(end, { target: { value: "7" } });
  await userEvent.click(screen.getByRole("button", { name: "Übernehmen" }));
  expect(onChange).toHaveBeenCalledExactlyOnceWith("v1", 0, 7);
});
