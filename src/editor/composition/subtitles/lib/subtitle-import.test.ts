import { beforeEach, expect, it, vi } from "vitest";
import { engineCall } from "../../../lib/engine";
import fixture from "../test/srt-preview.json";
import animated from "../test/srt-animated-preview.json";
import { inspectSrt, readSrtFile, srtPreviewSchema, SRT_MAX_BYTES } from "./subtitle-import";

vi.mock("../../../lib/engine", () => ({ engineCall: vi.fn() }));
beforeEach(() => { vi.mocked(engineCall).mockReset().mockResolvedValue(fixture); });

it("validates the shared actual native SRT plan and explicit target", async () => {
  expect(await inspectSrt(1, "source text")).toEqual(fixture);
  expect(engineCall).toHaveBeenCalledExactlyOnceWith("text.srtPreview", { comp: 1, text: "source text" });
  await expect(inspectSrt(2, "source text")).rejects.toThrow("anderen Komposition");
});
it.each([{}, { ...fixture, format: "vtt" }, { ...fixture, cues: [] }, { ...fixture, duration: 0.5 },
  { ...fixture, cues: [fixture.cues[1], fixture.cues[0]] },
  { ...fixture, cues: [{ ...fixture.cues[0], end: 0 }] },
  { ...fixture, cues: [{ ...fixture.cues[0], sourceStart: 3 }] },
  { ...fixture, cues: [{ ...fixture.cues[0], text: "   " }] },
  { ...fixture, cues: [{ ...fixture.cues[0], text: "🌿".repeat(1001) }] },
  { ...fixture, frameRate: Number.NaN }, { ...fixture, unexpected: true },
])("rejects broken or incompatible preview responses %j", response => {
  expect(srtPreviewSchema.safeParse(response).success).toBe(false);
});
it("rejects empty and oversized input before IPC and reports IPC errors", async () => {
  await expect(inspectSrt(1, " \n")).rejects.toThrow();
  await expect(inspectSrt(1, "x".repeat(SRT_MAX_BYTES + 1))).rejects.toThrow();
  expect(engineCall).not.toHaveBeenCalled();
  vi.mocked(engineCall).mockRejectedValueOnce(new Error("Native validation failed"));
  await expect(inspectSrt(1, "bad SRT")).rejects.toThrow("Native validation failed");
});
it("reads only bounded UTF-8 SRT files, preserving multiline literal content", async () => {
  const file = new File(["placeholder"], "captions.SRT");
  Object.defineProperty(file, "arrayBuffer", { value: async () => new TextEncoder().encode("$1.layer\r\nZweite Zeile 🌿").buffer });
  expect(await readSrtFile(file)).toBe("$1.layer\r\nZweite Zeile 🌿");
  await expect(readSrtFile(new File([], "empty.srt"))).rejects.toThrow();
  await expect(readSrtFile(new File(["x"], "captions.vtt"))).rejects.toThrow();
  await expect(readSrtFile(new File(["x".repeat(SRT_MAX_BYTES+1)], "large.srt"))).rejects.toThrow();
  const broken = new File(["x"], "broken.srt");
  Object.defineProperty(broken, "arrayBuffer", { value: async () => new Uint8Array([0xff, 0xff]).buffer });
  await expect(readSrtFile(broken)).rejects.toThrow("UTF-8");
});

it("validates complete animated plans and binds the requested preset", async () => {
  vi.mocked(engineCall).mockResolvedValue(animated);
  expect(await inspectSrt(1, "SRT", "typewriter")).toEqual(animated);
  await expect(inspectSrt(1, "SRT", "fadeUpCharacters")).rejects.toThrow("anderen Animation");
  await expect(inspectSrt(1, "SRT")).rejects.toThrow("anderen Animation");
});
it.each([
  { ...animated, animation: "bounceInWords" },
  { ...animated, cues: fixture.cues },
  { ...animated, cues: animated.cues.map(cue => ({ ...cue, animationEnd: cue.end })) },
  { ...animated, cues: animated.cues.map(cue => ({ ...cue, animationEnd: cue.start })) },
  { ...animated, cues: animated.cues.map(cue => ({ ...cue, animationEnd: cue.end - 0.001 })) },
  { ...animated, cues: [{ ...animated.cues[0], end: 0.04, animationEnd: 0.02 }] },
  { ...fixture, cues: animated.cues },
])("rejects incompatible, missing, out-of-cue and incorrect frame windows %j", response => expect(srtPreviewSchema.safeParse(response).success).toBe(false));

it.each(["little endian", "big endian"])("decodes UTF-16 %s SRT including CRLF and surrogate pairs", async order => {
  const text = "1\r\n00:00:00,000 --> 00:00:01,000\r\nGrüße 🌿";
  const marked = "\uFEFF" + text;
  const buffer = new ArrayBuffer(marked.length * 2);
  const view = new DataView(buffer);
  for (let i = 0; i < marked.length; i++) view.setUint16(i * 2, marked.charCodeAt(i), order === "little endian");
  expect(await readSrtFile(new File([buffer], "clip.srt"))).toBe(text);
});

it("rejects truncated UTF-16, invalid surrogate pairs and text above the converted byte limit", async () => {
  for (const bytes of [[0xfe, 0xff, 0x01], [0xff, 0xfe, 0x00, 0xd8]]) {
    await expect(readSrtFile(new File([new Uint8Array(bytes)], "broken.srt"))).rejects.toThrow("Textkodierung");
  }
  const expanded = new Uint8Array(200_002).fill(0x4e);
  expanded.set([0xfe, 0xff]);
  await expect(readSrtFile(new File([expanded], "large.srt"))).rejects.toThrow("Konvertierung");
});
