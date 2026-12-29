const TITLES = ["VORSCHAU", "Bewegung mit Unschärfe", "Ebene für Ebene"];
const SHAPES = [["rect", "#7065ee"], ["ellipse", "#ee6593"], ["rect", "#22c39a"], ["ellipse", "#f0b429"]];
const LOOK = [["ec.color.curves", "rgb", "0,0 0.25,0.2 0.75,0.82 1,1"], ["ec.stylize.glow", "radius", 40], ["ec.blur.gaussian", "blurriness", 8]];

export async function buildProject(call, { kind, fps, seconds = 10, width = 1920, height = 1080, clip }) {
  if (kind === "demo") {
    await call("file.openDemoProject", {});
    return call("comp.settings", { frameRate: fps, width, height });
  }
  await call("file.newProject", {});
  await call("comp.new", { name: `Takt ${kind}`, width, height, duration: seconds, frameRate: fps });
  if (clip) {
    await call("file.import", { paths: [clip], addToComp: true });
  }
  await call("layer.newSolid", { name: "Tönung", color: "#101828", width, height });
  await call("prop.set", { path: "transform/opacity", value: clip ? 25 : 100 });
  const animate = async (layer, from, to, phase) => {
    const end = seconds - 0.2;
    for (const [time, value] of [[phase, from], [end / 2 + phase / 2, to], [end, from]])
      await call("prop.addKey", { layer, path: "transform/position", time, value: [...value, 0] });
    for (const [time, value] of [[0, 0], [end, 180]]) await call("prop.addKey", { layer, path: "transform/rotation", time, value });
  };
  for (const [index, [shape, fill]] of SHAPES.entries()) {
    const { layer } = await call("layer.newShape", { kind: shape, size: [width / 7, width / 7], position: [width * (0.2 + index * 0.2), height * 0.3], fill });
    await animate(layer, [width * (0.15 + index * 0.2), height * 0.3], [width * (0.85 - index * 0.2), height * 0.75], index * 0.2);
    await call("layer.setSwitch", { layers: [layer], switch: "motionBlur", value: true });
  }
  for (const [index, text] of TITLES.entries()) {
    const { layer } = await call("layer.newText", { text, position: [width / 2, height * (0.3 + index * 0.22)], fill: "#ffffff", size: height / 9, justify: "center" });
    await animate(layer, [width * 0.3, height * (0.3 + index * 0.22)], [width * 0.7, height * (0.35 + index * 0.2)], index * 0.3);
    await call("layer.setSwitch", { layers: [layer], switch: "motionBlur", value: true });
    if (index === 0) await call("effect.apply", { layers: [layer], effect: "ec.stylize.glow" });
  }
  await call("comp.setSwitch", { switch: "motionBlur", value: true });
  if (kind === "heavy") {
    const { layer } = await call("layer.newAdjustment", { name: "Look" });
    for (const [index, [effect, property, value]] of LOOK.entries()) {
      await call("effect.apply", { effect });
      await call("prop.set", { layer, path: `effects/#${index + 1}/${property}`, value });
    }
  }
  await call("layer.deselectAll", {}).catch(() => {});
  return call("comp.settings", { background: [0, 0, 0] });
}
