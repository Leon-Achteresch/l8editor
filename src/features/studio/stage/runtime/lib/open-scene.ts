import type { OpenScene } from "../types/stage-scene";

export const openScene: OpenScene = async (job) => ({
  frames: Math.max(1, Math.round(job.duration * job.fps)),
  hasSound: false,
  layout: async () => [],
  sound: async () => null,
  frame: async (index, width, height) => {
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) pixels.set([(x / width) * 255, (y / height) * 255, (index * 8) % 256, 255], (y * width + x) * 4);
    }
    return pixels.buffer;
  },
});
