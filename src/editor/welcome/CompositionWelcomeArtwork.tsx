import { ArrowUpRight, Layers3 } from "lucide-react";

export function CompositionWelcomeArtwork() {
  return <div className="welcome-artwork" aria-hidden="true">
    <div className="welcome-artwork-orbit welcome-artwork-orbit-outer" />
    <div className="welcome-artwork-orbit welcome-artwork-orbit-inner" />
    <div className="welcome-artwork-frame welcome-artwork-frame-back" />
    <div className="welcome-artwork-frame welcome-artwork-frame-middle" />
    <div className="welcome-artwork-frame welcome-artwork-frame-front">
      <div className="welcome-artwork-label"><Layers3 size={13} /><span>Eine Idee. Unendlich viele Ebenen.</span><ArrowUpRight size={14} /></div>
      <div className="welcome-artwork-sculpture"><span /><span /><span /></div>
      <div className="welcome-artwork-caption"><span>Make it<br /><strong>move.</strong></span><span className="welcome-artwork-mark">L8</span></div>
      <div className="welcome-artwork-timeline"><i /><i /><i /><span /></div>
    </div>
    <span className="welcome-artwork-coordinate">IDEA → MOTION</span>
  </div>;
}
