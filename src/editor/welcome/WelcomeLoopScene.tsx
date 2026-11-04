import { useId } from "react";
import { m } from "motion/react";
import { useWelcomeScene } from "./hooks/use-welcome-scene";
import type { WelcomeAnimationProps } from "./types/welcome-animation";

export function WelcomeLoopScene({ progress }: WelcomeAnimationProps) {
  const id = useId();
  const { orbX, orbY, orbRotate, orbScaleY, blink, shadowX, shadowScale, cursorX, cursorY, cursorOpacity, companionY, squareRotate } = useWelcomeScene(progress);

  return <svg className="welcome-loop-scene" viewBox="300 20 560 290" fill="none" aria-hidden="true">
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
    <m.g style={{ x: cursorX, y: cursorY, opacity: cursorOpacity }}>
      <path d="m0 0 3 25 7-7 9 1z" fill="var(--l8-primary-ink)" stroke="white" strokeWidth="2" strokeLinejoin="round" />
    </m.g>
  </svg>;
}
