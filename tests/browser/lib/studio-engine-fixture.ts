import type { Snapshot } from "../../../src/editor/types/editor";

const OPEN_PROJECT = "C:/Videos/L8 Studio/Produktfilm/Produktfilm.ecproj";
const DURATION = 24;
const FRAME_RATE = 30;

function picture() {
  const canvas = document.createElement("canvas");
  canvas.width = 960;
  canvas.height = 540;
  const pen = canvas.getContext("2d");
  if (pen) {
    const sky = pen.createLinearGradient(0, 0, 960, 540);
    sky.addColorStop(0, "#23395b");
    sky.addColorStop(1, "#e4572e");
    pen.fillStyle = sky;
    pen.fillRect(0, 0, 960, 540);
    pen.fillStyle = "#fffaf0";
    pen.font = "bold 84px sans-serif";
    pen.fillText("Neu im Herbst", 180, 292);
    pen.beginPath();
    pen.arc(780, 140, 46, 0, Math.PI * 2);
    pen.fill();
  }
  return canvas.toDataURL("image/png");
}

const layer = (id: number, name: string, type: string, from: number, to: number, more: object = {}) =>
  ({ id, name, type, in: from, out: to, start: from, stretch: 100, index: id, label: "Blue", switches: { video: true, audio: true, locked: false }, ...more });

function openComp(id = 1): NonNullable<Snapshot["comp"]> {
  const layers = [
    layer(1, "Titel", "Text", 0.5, 4.5), layer(2, "Bauchbinde", "Text", 9, 13),
    layer(3, "Außenaufnahme", "Footage", 0, 8.2, { hasAudio: true }), layer(4, "Nahaufnahme", "Footage", 8.2, 15.6, { hasAudio: true }), layer(5, "Abspann", "Footage", 15.6, DURATION, { hasAudio: true }),
    layer(6, "Musik", "Footage", 0, DURATION, { audioOnly: true, hasAudio: true }),
  ];
  const extra = id === 1 ? [] : Array.from({ length: 9 }, (_, index) => layer(20 + index, `Form ${index + 1}`, "Shape", 0, DURATION));
  return { id, name: COMPOSITIONS.find((item) => item.id === id)?.name ?? "Szene", width: 1920, height: 1080, duration: DURATION, frameRate: FRAME_RATE, layers: [...extra, ...layers],
    timelineTracks: [...extra.map(({ id: shape, name }) => ({ id: `s${shape}`, name, kind: "video" as const, layers: [shape] })),
      { id: "v2", name: "Titel", kind: "video", layers: [1, 2] }, { id: "v1", name: "Video", kind: "video", layers: [3, 4, 5] }, { id: "a1", name: "Musik", kind: "audio", layers: [6] },
    ] };
}

const COMPOSITIONS = [
  { id: 3, name: "2 Datum", type: "Composition", usageCount: 1, duration: 3 }, { id: 2, name: "1 Hook", type: "Composition", usageCount: 1, duration: 2 },
  { id: 1, name: "Hauptkomposition", type: "Composition", usageCount: 0, duration: DURATION },
];

export function studioEngine({ empty, scenes }: { empty: boolean; scenes: boolean }) {
  const frame = picture();
  const ids = ["edit.undo", "edit.redo", "edit.clear", "edit.copy", "time.set", "layer.split", "file.open", "file.save", "file.newProject"];
  const commands = ids.map((id) => ({ id, label: id, params: "{}", enabled: true, why: null }));
  const bindings = { preset: "Standard", commands: [
    { key: "edit.clear", command: "edit.clear", label: "Löschen", scope: "Application", keys: ["Delete"] },
    { key: "edit.copy", command: "edit.copy", label: "Kopieren", scope: "Application", keys: ["Cmd+C"] },
    { key: "edit.undo", command: "edit.undo", label: "Rückgängig", scope: "Application", keys: ["Cmd+Z"] },
  ] };
  const calls: { command: string; params: Record<string, unknown> }[] = [];
  let snapshot: Snapshot = {
    project: { path: empty ? null : OPEN_PROJECT, dirty: false, time: 2, epoch: 1, selectedLayers: [], items: empty ? [] : scenes ? COMPOSITIONS : COMPOSITIONS.slice(2) },
    layer: null, viewer: [], comp: empty ? null : openComp(scenes ? 2 : 1),
  };
  const state = () => ({ snapshot, commands, commandsRevision: 1, bindings, ...(snapshot.comp ? { frame: { src: frame, time: snapshot.project.time } } : {}), commandSucceeded: true });
  const run = (command: string, params: Record<string, unknown>) => {
    if (command !== "project.summary") calls.push({ command, params });
    const { project } = snapshot;
    if (command === "time.set" && typeof params.time === "number") snapshot = { ...snapshot, project: { ...project, time: params.time } };
    if (command === "layer.select" && Array.isArray(params.layers)) snapshot = { ...snapshot, project: { ...project, selectedLayers: params.layers.filter((id) => typeof id === "number") } };
    if (command === "file.open" && typeof params.path === "string") snapshot = { ...snapshot, project: { ...project, path: params.path, epoch: (project.epoch ?? 0) + 1 }, comp: openComp() };
    if (command === "comp.open" && typeof params.comp === "number") snapshot = { ...snapshot, comp: openComp(params.comp) };
    if ("studioFails" in window && window.studioFails) return { ...state(), error: "invalid parameters for `demo`: something is broken", commandSucceeded: false };
    return state();
  };
  return { calls, state, run, frame };
}
