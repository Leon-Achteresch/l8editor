import { afterEach, beforeEach, expect, it, vi } from "vitest";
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

it("keeps the last of several quick choices", async () => {
  const { opened } = fakeAudioOutputs(["a", "b", "c"]);
  const choose = await start("");
  for (const id of ["a", "b", "c"]) choose(id);
  await vi.waitFor(() => expect(opened[0].sinkId).toBe("c"));
  await Promise.resolve();
  expect(opened[0].sinkId).toBe("c");
});
