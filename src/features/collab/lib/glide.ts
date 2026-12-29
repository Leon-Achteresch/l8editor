import type { Glide } from "../types/glide";

const SETTLED = 0.3;
const SMOOTHING_MS = 45;

export function createGlide(element: HTMLElement, reduced: () => boolean): Glide {
  let current: [number, number] | null = null;
  let target: [number, number] = [0, 0];
  let frame = 0;
  let last = 0;
  const draw = () => {
    if (current) element.style.transform = `translate3d(${current[0]}px, ${current[1]}px, 0)`;
  };
  const step = (now: number) => {
    frame = 0;
    if (!current) return;
    const share = 1 - Math.exp(-Math.min(100, now - last) / SMOOTHING_MS);
    last = now;
    const [dx, dy] = [target[0] - current[0], target[1] - current[1]];
    const arrived = Math.abs(dx) < SETTLED && Math.abs(dy) < SETTLED;
    current = arrived ? target : [current[0] + dx * share, current[1] + dy * share];
    draw();
    if (!arrived) frame = requestAnimationFrame(step);
  };
  const cancel = () => { if (frame) cancelAnimationFrame(frame); frame = 0; };
  return {
    to(x, y) {
      target = [x, y];
      if (!current || reduced()) {
        cancel();
        current = target;
        element.dataset.visible = "true";
        draw();
        return;
      }
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(step); }
    },
    hide() {
      cancel();
      current = null;
      delete element.dataset.visible;
    },
    stop: cancel,
  };
}
