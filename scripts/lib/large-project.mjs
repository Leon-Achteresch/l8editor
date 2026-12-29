const WIDTH = 1920;
const HEIGHT = 1080;
const DURATION = 10;
const KEYS_PER_PROPERTY = 5;
const VISIBLE_SECONDS = 1;

const sourceOf = (index, media) => {
  const position = [WIDTH * (0.1 + (index % 9) * 0.1), HEIGHT * (0.1 + (index % 7) * 0.12)];
  if (index % 4 === 1) return { command: "layer.newText", params: { text: `Titel ${index}`, position, fill: "#ffffff", size: 48 } };
  if (index % 4 === 2) return { command: "layer.newShape", params: { kind: index % 8 === 2 ? "rect" : "ellipse", size: [160, 160], position, fill: "#7065ee" } };
  if (index % 4 === 3 || media.length === 0) return { command: "layer.newSolid", params: { name: `Fläche ${index}`, color: "#22c39a", width: 240, height: 240 } };
  return { command: "layer.addItem", params: { item: media[(index / 4) % media.length], time: 0 } };
};

const keysOf = (index) => ["position", "rotation"].flatMap((property) => Array.from({ length: KEYS_PER_PROPERTY }, (_, key) => ({
  command: "prop.addKey",
  params: { layer: "$1.layer", path: `transform/${property}`, time: key * DURATION / KEYS_PER_PROPERTY,
    value: property === "rotation" ? (index * 7 + key * 40) % 360 : [(index * 53 + key * 190) % WIDTH, (index * 31 + key * 110) % HEIGHT, 0] },
})));

export async function buildLargeProject(call, { path, layers = 200, media = [] }) {
  await call("file.newProject", {});
  await call("comp.new", { name: "Großes Projekt", width: WIDTH, height: HEIGHT, duration: DURATION, frameRate: 30 });
  if (media.length > 0) await call("file.import", { paths: media, addToComp: false });
  const items = (await call("project.summary", {})).items.filter((item) => item.type === "Footage").map((item) => item.id);
  for (let index = 0; index < layers; index++) {
    const start = index * (DURATION - VISIBLE_SECONDS) / layers;
    await call("engine.batch", { label: "Ebene", steps: [sourceOf(index, items), ...keysOf(index),
      { command: "layer.timing", params: { layers: ["$1.layer"], in: start, out: start + VISIBLE_SECONDS } }] });
  }
  await call("layer.select", { layers: [] });
  await call("file.saveAs", { path });
}
