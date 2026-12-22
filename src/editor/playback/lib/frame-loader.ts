import type { FrameLoader, FrameLoaderOptions } from "../types/frame-loader";

interface Slot {
  frame: number | null;
  loading: boolean;
  pixels: Uint8Array<ArrayBuffer> | null;
}

export function createFrameLoader({ frameBytes, slots: count, memory, read, onLoad, onError }: FrameLoaderOptions): FrameLoader {
  const slots: Slot[] = Array.from({ length: count }, () => ({ frame: null, loading: false, pixels: null }));
  let disposed = false;
  let wanted: readonly number[] = [];

  const load = async (slot: Slot, frame: number) => {
    const offset = memory ? slots.indexOf(slot) * frameBytes : null;
    slot.frame = frame;
    slot.loading = true;
    slot.pixels = null;
    try {
      const data = await read(frame, offset);
      if (disposed) return;
      const pixels = offset !== null && memory ? new Uint8Array(memory, offset, frameBytes) : data && new Uint8Array(data);
      if (pixels?.byteLength !== frameBytes) throw new Error("Unvollständiges Vorschaubild.");
      slot.pixels = pixels;
      slot.loading = false;
      onLoad();
    } catch (error) {
      if (disposed) return;
      disposed = true;
      onError(error);
    } finally {
      slot.loading = false;
      if (!disposed) fill();
    }
  };

  const fill = () => {
    const held = new Set(slots.map((slot) => slot.frame));
    for (const frame of wanted) {
      if (held.has(frame)) continue;
      const slot = slots.find((candidate) => !candidate.loading && (candidate.frame === null || !wanted.includes(candidate.frame)));
      if (!slot) return;
      held.add(frame);
      void load(slot, frame);
    }
  };

  return {
    want(frames) {
      if (disposed) return;
      wanted = frames.slice(0, count);
      fill();
    },
    get: (frame) => slots.find((slot) => slot.frame === frame)?.pixels ?? undefined,
    dispose() { disposed = true; wanted = []; },
  };
}
