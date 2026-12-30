import { ease } from "./lib/ease";
import { clamp, interpolate, lerp, mix } from "./lib/interpolate";
import { between, noise, random } from "./lib/noise";
import { sequence } from "./lib/sequence";
import { spring, stagger } from "./lib/spring";

export const motion = { spring, interpolate, ease, stagger, noise, random, between, sequence, clamp, lerp, mix };
