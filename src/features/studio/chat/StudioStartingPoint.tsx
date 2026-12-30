import { useState } from "react";
import { Button } from "@/components/ui/button";
import { StudioHalftone } from "../shell/StudioHalftone";
import type { StudioStartingPointProps } from "./types/studio-starting-point";

export function StudioStartingPoint({ point, onPick }: StudioStartingPointProps) {
  const [playing, setPlaying] = useState(false);
  const play = () => setPlaying(true);
  const pause = () => setPlaying(false);
  return <Button variant="ghost" className="studio-start-point" onClick={() => onPick(point.text)} onPointerEnter={play} onPointerLeave={pause} onFocus={play} onBlur={pause}>
    <span className="studio-start-picture"><StudioHalftone picture={point.picture} playing={playing} /></span>
    {point.title}
  </Button>;
}
