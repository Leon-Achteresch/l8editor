import { afterEach, beforeEach, expect, it, onTestFinished, vi } from "vitest";
import { fakeAudioOutputs } from "@/test/fake-audio-outputs";

beforeEach(() => vi.resetModules());
afterEach(() => vi.unstubAllGlobals());

async function start(id: string) {
  const { useEditorSettings } = await import("@/stores/editor-settings-store");
  const choose = (next: string) => useEditorSettings.getState().change("playback", { audioOutput: { id: next, label: next } });
  choose(id);
  const { previewAudioContext } = await import("./preview-audio-context");
  previewAudioContext();
  return choose;
}

it("plays on the chosen device and switches while playing", async () => {
  const { opened } = fakeAudioOutputs(["a", "b"]);
  const choose = await start("a");
  await vi.waitFor(() => expect(opened[0].sinkId).toBe("a"));
  choose("b");
  await vi.waitFor(() => expect(opened[0].sinkId).toBe("b"));
  choose("");
  await vi.waitFor(() => expect(opened[0].sinkId).toBe(""));
  expect(opened).toHaveLength(1);
});

it("falls back to the system while the device is unplugged and returns to it", async () => {
  const { opened, connect } = fakeAudioOutputs(["a"]);
  await start("a");
  await vi.waitFor(() => expect(opened[0].sinkId).toBe("a"));
  connect([]);
  await vi.waitFor(() => expect(opened[0].sinkId).toBe(""));
  connect(["a"]);
  await vi.waitFor(() => expect(opened[0].sinkId).toBe("a"));
});

it.each([[["a", "b", "c"]], [["b", "a"]], [["b", ""]]])("ends on the last of the quick choices %j", async (choices) => {
  const { opened } = fakeAudioOutputs(["a", "b", "c"]);
  const choose = await start("a");
  const { audioRouted } = await import("./preview-audio-context");
  await audioRouted();
  expect(opened[0].sinkId).toBe("a");
  for (const id of choices) {
    choose(id);
    await new Promise((resolve) => { setTimeout(resolve, 2); });
  }
  await audioRouted();
  expect(opened[0].sinkId).toBe(choices.at(-1));
});

it("does not hold the preview back when a device never answers", async () => {
  vi.useFakeTimers();
  onTestFinished(() => { vi.useRealTimers(); });
  const { opened } = fakeAudioOutputs(["a"]);
  await start("");
  opened[0].setSinkId = () => new Promise(() => {});
  const { useEditorSettings } = await import("@/stores/editor-settings-store");
  useEditorSettings.getState().change("playback", { audioOutput: { id: "a", label: "a" } });
  const { audioRouted } = await import("./preview-audio-context");
  const ready = vi.fn();
  void audioRouted().then(ready);
  await vi.advanceTimersByTimeAsync(399);
  expect(ready).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(ready).toHaveBeenCalled();
});
