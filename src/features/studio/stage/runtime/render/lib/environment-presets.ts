import type { EnvironmentName, EnvironmentPreset } from "../types/look";

export const ENVIRONMENTS: Record<EnvironmentName, EnvironmentPreset> = {
  studio: {
    top: "#8f949c", horizon: "#4a4d54", bottom: "#2c2e33", power: 1, ambient: 1,
    softboxes: [
      { from: [-1.5, 6, 3], size: [3.6, 2.4], color: "#ffffff", power: 5.2 },
      { from: [-7, 2, 3.5], size: [1.3, 3.4], color: "#f2f6ff", power: 4.2 },
      { from: [7, 1.6, 1], size: [0.8, 3.6], color: "#fff1e0", power: 5 },
      { from: [1, 1.6, -8], size: [5, 0.5], color: "#ffffff", power: 2.4 },
      { from: [2.4, 3.2, 7.6], size: [2.2, 1.3], color: "#f4f7ff", power: 1.5, edge: 0.9 },
    ],
    washes: [],
    look: { background: ["#3a3e46", "#1d1f24"], light: 1.12, sky: 1, reflections: 1, keyFrom: [-4, 4.8, 7], keyColor: "#fff9f1", keySize: 1.4, bloom: 0.25, vignette: 0.16 },
  },
  white: {
    top: "#ffffff", horizon: "#e4e7ec", bottom: "#cfd3da", power: 1, ambient: 0.62,
    softboxes: [
      { from: [0, 7, 1], size: [5, 4], color: "#ffffff", power: 2.6 },
      { from: [-7, 2, 3], size: [2, 3.4], color: "#ffffff", power: 2.6 },
      { from: [7, 1.4, 2], size: [0.7, 3.6], color: "#20242c", power: 0.4 },
    ],
    washes: [],
    look: { background: "#ffffff", light: 1, sky: 0.9, reflections: 1, keyFrom: [-3, 5, 7.5], keyColor: "#ffffff", keySize: 2, bloom: 0.08, vignette: 0.04 },
  },
  soft: {
    top: "#dcdad8", horizon: "#aeacaa", bottom: "#827f7c", power: 1, ambient: 0.95,
    softboxes: [
      { from: [-3, 6, 4], size: [5, 4], color: "#fffdf9", power: 2.6, edge: 0.6 },
      { from: [7, 2, 2], size: [2, 4], color: "#fff1e4", power: 1.8, edge: 0.6 },
    ],
    washes: [],
    look: { background: ["#efe9e1", "#d8cfc4"], light: 1.05, sky: 1.1, reflections: 0.9, keyFrom: [-4.5, 4.6, 7], keyColor: "#fffaf2", keySize: 2.6, bloom: 0.2, vignette: 0.12 },
  },
  daylight: {
    top: "#4f8fe0", horizon: "#d5e6f7", bottom: "#8d938f", power: 1.05, ambient: 0.85,
    softboxes: [
      { from: [-4, 6, 4], size: [0.7, 0.7], color: "#fff3d8", power: 26, edge: 0.7 },
      { from: [5, 5, -4], size: [4, 1.6], color: "#ffffff", power: 1.8, edge: 0.8 },
    ],
    washes: [],
    look: { background: ["#6ea8ec", "#dcebf8"], light: 1.2, sky: 0.95, reflections: 1, keyFrom: [-4, 5, 6.5], keyColor: "#fff6e4", keySize: 0.5, bloom: 0.2, vignette: 0.08 },
  },
  sunset: {
    top: "#3c3a63", horizon: "#e98a5b", bottom: "#4a2f33", power: 0.95, ambient: 0.8,
    softboxes: [
      { from: [-8, 1.6, 2.5], size: [1.7, 1.2], color: "#ffa04d", power: 14, edge: 0.6 },
      { from: [7, 3, -3], size: [2, 3], color: "#ff6f7d", power: 2.6, edge: 0.6 },
      { from: [2, 7, 1], size: [4, 2], color: "#8a86d8", power: 1.4, edge: 0.6 },
    ],
    washes: [{ from: [-7, 2.4, 2.5], color: "#ff8a3d", power: 1.5 }, { from: [7, 3, -2], color: "#c65b8f", power: 0.6 }],
    look: { background: ["#4a3f6b", "#f09a68"], light: 1.25, sky: 0.8, reflections: 1, keyFrom: [-5.5, 3.4, 6.5], keyColor: "#ffd6ac", keySize: 1, bloom: 0.45, vignette: 0.22 },
  },
  night: {
    top: "#0b0d1a", horizon: "#141a33", bottom: "#07080f", power: 0.9, ambient: 0.9,
    softboxes: [
      { from: [-7, 1.6, 2], size: [0.9, 4], color: "#ff2f7e", power: 9, edge: 0.35 },
      { from: [7, 1.8, 2], size: [0.9, 4], color: "#2f7dff", power: 10, edge: 0.35 },
      { from: [0, 7, 0], size: [4.4, 0.8], color: "#a795ff", power: 5, edge: 0.4 },
      { from: [0, 2.4, -8], size: [5, 0.25], color: "#cfd8ff", power: 3, edge: 0.4 },
      { from: [-2.4, 2.2, 7.6], size: [1.6, 2.6], color: "#8f9cff", power: 1.5, edge: 1.2 },
      { from: [3.2, 0.6, 7.4], size: [0.6, 3], color: "#ff8fc0", power: 1.2, edge: 0.8 },
    ],
    washes: [{ from: [-6, 2.6, 1.5], color: "#ff2f7e", power: 1.1 }, { from: [6, 2.8, 1.5], color: "#2f7dff", power: 1.3 }],
    look: { background: ["#080a14", "#10142a"], light: 0.6, sky: 0.5, reflections: 1.1, keyFrom: [-2, 5, 7], keyColor: "#dfe5ff", keySize: 1.6, bloom: 0.7, vignette: 0.24 },
  },
};
