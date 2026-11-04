import { useId } from "react";
import { m } from "motion/react";
import { useWelcomeScene } from "./hooks/use-welcome-scene";
import type { WelcomeAnimationProps } from "./types/welcome-animation";

export function WelcomeLoopScene({ progress }: WelcomeAnimationProps) {
  const id = useId();
  const { orbX, orbY, orbRotate, orbScaleY, blink, shadowX, shadowScale, cursorX, cursorY, cursorOpacity, selectionOpacity, selectionX, selectionY, companionY, squareRotate, oopsOpacity } = useWelcomeScene(progress);

  return <svg className="welcome-loop-scene" viewBox="0 0 960 340" fill="none" aria-hidden="true">
    <defs>
      <radialGradient id={`${id}-orb`} cx=".3" cy=".22" r=".85">
        <stop stopColor="#f7ff9b" /><stop offset=".55" stopColor="var(--l8-primary)" /><stop offset="1" stopColor="#a5b51a" />
      </radialGradient>
      <linearGradient id={`${id}-tile`} x1="0" y1="0" x2="1" y2="1">
        <stop stopColor="#d5cbff" /><stop offset="1" stopColor="var(--l8-label-violet)" />
      </linearGradient>
      <radialGradient id={`${id}-shadow`}>
        <stop stopColor="var(--l8-ink)" stopOpacity=".16" /><stop offset="1" stopColor="var(--l8-ink)" stopOpacity="0" />
      </radialGradient>
    </defs>
    <path d="M56 278H904" stroke="var(--l8-line-strong)" />
    <path d="M75 274v8m810-8v8" stroke="var(--l8-line-strong)" />
    <text x="83" y="142" className="welcome-scene-type">out of</text>
    <text x="79" y="237" className="welcome-scene-type welcome-scene-type-outline">frame.</text>
    <path d="M440 229C480 22 656 33 754 132" stroke="var(--l8-line-strong)" strokeDasharray="3 7" />
    <path d="m746 124 10 9-13 1" stroke="var(--l8-line-strong)" strokeLinecap="round" />
    <m.g style={{ rotate: squareRotate, transformOrigin: "746px 218px" }}>
      <rect x="701" y="173" width="90" height="90" rx="22" fill={`url(#${id}-tile)`} />
      <path d="m733 208 22 10-22 10z" fill="white" fillOpacity=".8" />
    </m.g>
    <m.g style={{ y: companionY }}>
      <circle cx="432" cy="252" r="25" fill="var(--l8-label-coral)" />
      <path d="M423 251v4m9-4v4" stroke="var(--l8-primary-ink)" strokeWidth="3" strokeLinecap="round" />
    </m.g>
    <m.g style={{ x: shadowX }}><m.ellipse cx="566" cy="275" rx="89" ry="14" fill={`url(#${id}-shadow)`} style={{ scaleX: shadowScale }} /></m.g>
    <m.g style={{ x: orbX, y: orbY }}>
      <m.g style={{ rotate: orbRotate, scaleY: orbScaleY }}>
        <circle r="66" fill={`url(#${id}-orb)`} />
        <ellipse cx="-23" cy="-32" rx="18" ry="10" fill="white" fillOpacity=".19" transform="rotate(-32 -23 -32)" />
        <m.g style={{ scaleY: blink }}>
          <path d="M-13-8v11M9-8v11" stroke="var(--l8-primary-ink)" strokeWidth="7" strokeLinecap="round" />
        </m.g>
        <path d="M-7 20q8 7 15-1" stroke="var(--l8-primary-ink)" strokeWidth="3" strokeLinecap="round" />
      </m.g>
    </m.g>
    <m.g style={{ x: selectionX, y: selectionY, opacity: selectionOpacity }} className="welcome-scene-selection">
      <rect x="-79" y="-79" width="158" height="158" strokeWidth="1" />
      {[[-79, -79], [79, -79], [-79, 79], [79, 79]].map(([x, y]) => <rect key={`${x}-${y}`} x={x - 3} y={y - 3} width="6" height="6" fill="var(--l8-plate)" />)}
      <rect x="-27" y="-101" width="54" height="16" rx="4" fill="var(--l8-label-violet)" stroke="none" />
      <text x="0" y="-90" textAnchor="middle" fill="white" stroke="none" className="welcome-scene-object-label">Idee_01</text>
    </m.g>
    <m.g style={{ opacity: oopsOpacity }}>
      <rect x="791" y="76" width="58" height="27" rx="13.5" fill="var(--l8-plate)" stroke="var(--l8-line)" />
      <text x="820" y="94" textAnchor="middle" className="welcome-scene-aside">ups.</text>
    </m.g>
    <m.g style={{ x: cursorX, y: cursorY, opacity: cursorOpacity }}>
      <path d="m0 0 3 25 7-7 9 1z" fill="var(--l8-primary-ink)" stroke="white" strokeWidth="2" strokeLinejoin="round" />
      <rect x="14" y="25" width="57" height="23" rx="7" fill="var(--l8-label-violet)" />
      <text x="42" y="40" fill="white" textAnchor="middle" className="welcome-scene-cursor-label">Zurück!</text>
    </m.g>
    <text x="80" y="310" className="welcome-scene-note">GUTE IDEEN HALTEN SICH NICHT AN RAHMEN.</text>
    <text x="881" y="310" textAnchor="end" className="welcome-scene-note">L8 / 001</text>
  </svg>;
}
