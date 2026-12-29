import type { EditorPixels } from "../../types/frame";
import type { AddonPlan } from "../types/addon-preview";

const LEAD_SHARE = 0.25;
const ROUNDS = 8;

export class AddonPlayer {
  private frames: (ImageData | undefined)[] = [];
  private arrived = 0;
  private rate = 1;
  private position = 0;
  private rounds = 0;
  private shown: ImageData | undefined;
  private request = 0;
  private last: number | undefined;

  constructor(private canvas: HTMLCanvasElement, private progress: HTMLElement, private onRest: () => void) {}

  load(plan: AddonPlan) {
    this.frames = Array.from({ length: plan.frames });
    this.arrived = 0;
    this.rate = plan.rate;
    this.position = 0;
    this.rounds = 0;
    this.shown = undefined;
    this.mark();
  }

  add(index: number, pixels: EditorPixels) {
    if (index >= this.frames.length || this.frames[index]) return;
    const image = new ImageData(pixels.data, pixels.width, pixels.height);
    this.frames[index] = image;
    if (!this.shown) this.draw(image);
    while (this.frames[this.arrived]) this.arrived += 1;
  }

  play() {
    if (this.request) return;
    this.last = undefined;
    this.rounds = 0;
    this.request = requestAnimationFrame(this.tick);
  }

  pause() {
    cancelAnimationFrame(this.request);
    this.request = 0;
  }

  dispose() {
    this.pause();
    this.frames = [];
    this.shown = undefined;
  }

  private ready() {
    return this.arrived > 0 && this.arrived >= this.frames.length * LEAD_SHARE;
  }

  private tick = (now: number) => {
    const passed = this.last === undefined ? 0 : (now - this.last) / 1000;
    this.last = now;
    if (this.ready()) {
      const next = this.position + passed * this.rate;
      const over = next >= this.frames.length;
      this.position = over ? 0 : Math.min(next, Math.max(this.arrived - 1, 0) + 0.99);
      if (over) this.rounds += 1;
      const image = this.frames[Math.floor(this.position)];
      if (image && image !== this.shown) this.draw(image);
      this.mark();
      if (this.rounds >= ROUNDS) {
        this.request = 0;
        this.onRest();
        return;
      }
    }
    this.request = requestAnimationFrame(this.tick);
  };

  private mark() {
    this.progress.style.transform = `scaleX(${this.frames.length ? this.position / this.frames.length : 0})`;
  }

  private draw(image: ImageData) {
    this.shown = image;
    if (this.canvas.width !== image.width || this.canvas.height !== image.height) {
      this.canvas.width = image.width;
      this.canvas.height = image.height;
    }
    this.canvas.getContext("2d")?.putImageData(image, 0, 0);
  }
}
