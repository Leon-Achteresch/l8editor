import type { MatchCutPlan } from "../types/text-match-cut";

export function matchCutBatch(plan: MatchCutPlan) {
  const { settings, width, height, frameRate } = plan;
  const steps: { command: string; params: Record<string, unknown> }[] = [
    { command: "comp.new", params: { name: `Match Cut · ${settings.text}`, width, height, frameRate, duration: settings.duration, background: plan.paper } },
    { command: "time.set", params: { time: 0 } },
    { command: "layer.newSolid", params: { comp: "$1.comp", name: "Papier", color: plan.paper, width, height } },
  ];
  for (const scene of plan.scenes) {
    steps.push({ command: "layer.newSolid", params: { comp: "$1.comp", name: `Markierung ${scene.index + 1}`, color: settings.highlight, width: Math.ceil(scene.highlightWidth), height: Math.ceil(scene.highlightHeight) } });
    const highlight = `$${steps.length}.layer`;
    steps.push(
      { command: "prop.set", params: { comp: "$1.comp", layer: highlight, path: "transform/position", value: [width / 2, height / 2, 0] } },
      { command: "layer.timing", params: { comp: "$1.comp", layer: highlight, in: scene.start, out: scene.end } },
      { command: "layer.newText", params: { comp: "$1.comp", name: `Ausschnitt ${scene.index + 1}`, text: scene.lines.join("\n"), font: scene.font, size: scene.size, leading: scene.leading, fill: plan.ink, justify: "left", kerning: 0, position: [scene.x, scene.y] } },
    );
    const text = `$${steps.length}.layer`;
    steps.push({ command: "layer.timing", params: { comp: "$1.comp", layer: text, in: scene.start, out: scene.end } });
  }
  steps.push({ command: "layer.select", params: { comp: "$1.comp", layers: [] } });
  return { label: `Text Match Cut · ${settings.text}`, atomic: true, steps };
}
