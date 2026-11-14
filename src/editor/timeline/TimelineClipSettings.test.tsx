import { act, fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TimelineClipSettings } from "./TimelineClipSettings";

const clip = { id: 7, name: "Title", type: "Text", in: 0, out: 5, start: 0, stretch: 100 };
const tracks = [{ id: "v1", name: "Video", kind: "video" as const, layers: [7] }];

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
