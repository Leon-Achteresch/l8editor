import { cubicBezier, useTransform } from "motion/react";
import type { MotionValue } from "motion/react";
import { WELCOME_BEATS } from "../lib/welcome-loop";

const welcomeEaseOut = cubicBezier(0.22, 1, 0.36, 1);

export function useWelcomeScene(progress: MotionValue<number>) {
  const orbX = useTransform(progress, WELCOME_BEATS, [566, 566, 600, 664, 738, 738, 738, 642, 566, 554, 566, 566], { ease: welcomeEaseOut });
  const orbY = useTransform(progress, WELCOME_BEATS, [178, 178, 122, 199, 147, 147, 147, 106, 178, 187, 178, 178]);
  const orbRotate = useTransform(progress, WELCOME_BEATS, [-8, -8, 8, 22, 32, 23, 23, -18, -8, -12, -8, -8], { ease: welcomeEaseOut });
  const orbScaleY = useTransform(progress, [0, 0.27, 0.3, 0.33, 0.69, 0.72, 0.76, 1], [1, 1, 0.85, 1, 1, 0.88, 1, 1]);
  const blink = useTransform(progress, [0, 0.15, 0.16, 0.175, 0.45, 0.46, 0.475, 0.87, 0.88, 0.895, 1], [1, 1, 0.1, 1, 1, 0.1, 1, 1, 0.1, 1, 1]);
  const shadowX = useTransform(orbX, (x) => x - 566);
  const shadowScale = useTransform(orbY, [100, 200], [0.55, 1.1]);
  const cursorX = useTransform(progress, WELCOME_BEATS, [824, 824, 824, 824, 824, 786, 758, 662, 586, 616, 824, 824], { ease: welcomeEaseOut });
  const cursorY = useTransform(progress, WELCOME_BEATS, [286, 286, 286, 286, 286, 176, 165, 124, 196, 230, 286, 286], { ease: welcomeEaseOut });
  const cursorOpacity = useTransform(progress, [0, 0.34, 0.4, 0.8, 0.91, 1], [0, 0, 1, 1, 0, 0]);
  const selectionOpacity = useTransform(progress, [0, 0.25, 0.3, 0.49, 0.54, 0.82, 0.88, 1], [1, 1, 0, 0, 1, 1, 1, 1]);
  const selectionX = useTransform(progress, WELCOME_BEATS, [566, 566, 566, 566, 738, 738, 738, 642, 566, 554, 566, 566], { ease: welcomeEaseOut });
  const selectionY = useTransform(progress, WELCOME_BEATS, [178, 178, 178, 178, 147, 147, 147, 106, 178, 187, 178, 178]);
  const companionY = useTransform(progress, WELCOME_BEATS, [0, 0, -8, 0, 0, -4, 0, -9, 0, 0, 0, 0]);
  const squareRotate = useTransform(progress, WELCOME_BEATS, [12, 12, 12, 7, 18, 12, 12, 5, 12, 12, 12, 12], { ease: welcomeEaseOut });
  const oopsOpacity = useTransform(progress, [0, 0.35, 0.4, 0.48, 0.53, 1], [0, 0, 1, 1, 0, 0]);

  return { orbX, orbY, orbRotate, orbScaleY, blink, shadowX, shadowScale, cursorX, cursorY, cursorOpacity, selectionOpacity, selectionX, selectionY, companionY, squareRotate, oopsOpacity };
}
