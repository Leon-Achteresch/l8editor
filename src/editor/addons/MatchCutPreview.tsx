import { Pause, Play } from "lucide-react";
import { IconButton } from "@/components/interaction/IconButton";
import { useMatchCutPreview } from "./hooks/use-match-cut-preview";
import type { MatchCutPreviewProps } from "./types/text-match-cut";

export function MatchCutPreview({ plan, playing, onPlayingChange }: MatchCutPreviewProps) {
  const { scene, running, reducedMotion } = useMatchCutPreview(plan, playing);
  return <div className="match-cut-preview">
    <div className="match-cut-preview-stage">
      {plan && scene ? <svg role="img" aria-label={`Match-Cut-Vorschau: ${plan.settings.text}`} viewBox={`0 0 ${plan.width} ${plan.height}`} style={{ aspectRatio: `${plan.width} / ${plan.height}` }}>
        <rect width={plan.width} height={plan.height} fill={plan.paper} />
        <rect x={(plan.width - scene.highlightWidth) / 2} y={(plan.height - scene.highlightHeight) / 2} width={scene.highlightWidth} height={scene.highlightHeight} fill={plan.settings.highlight} />
        <text x={scene.x} y={scene.y} fontFamily={scene.font} fontSize={scene.size} fill={plan.ink} style={{ fontKerning: "none" }}>
          {scene.lines.map((line, index) => <tspan key={index} x={scene.x} dy={index === 0 ? 0 : scene.leading}>{line}</tspan>)}
        </text>
      </svg> : <p>Vorschau nicht verfügbar.</p>}
    </div>
    <div className="match-cut-preview-transport">
      <IconButton icon={running ? <Pause size={14} /> : <Play size={14} />} title={running ? "Vorschau pausieren" : "Vorschau abspielen"} tooltip={reducedMotion ? "Bei reduzierter Bewegung bleibt die Vorschau statisch." : "Textwechsel im gewählten Tempo ansehen"} disabled={!plan || Boolean(reducedMotion)} onClick={() => onPlayingChange(!playing)} />
      <span>{reducedMotion ? "Statische Vorschau" : "Vorschau"}</span>
      <small>{plan ? `${plan.width} × ${plan.height} · ${plan.scenes.length} Schnitte` : "—"}</small>
    </div>
  </div>;
}
