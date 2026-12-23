import type { KeyframeMarqueeProps } from "./types/keyframe-marquee";

export function KeyframeMarquee({ rect }: KeyframeMarqueeProps) {
  return <div className="keyframe-marquee" aria-hidden="true" style={rect} />;
}
