import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { MotionPoster } from "./motion-poster";
import type { AuthShellProps } from "./types/auth-shell";
import "./auth.css";

export function AuthShell({ children }: AuthShellProps) {
  const { reveal } = useMotionFeedback();
  return (
    <main className="auth-shell">
      <m.section {...reveal} className="auth-stage" aria-label="l8 editor motion studio">
        <a className="auth-brand" href="/" aria-label="l8 editor home">
          <img src="/brand/l8-editor.svg" width="42" height="42" alt="" />
          <span>l8 editor<span className="auth-brand-caption">Independent motion. Infinite possibilities.</span></span>
        </a>
        <div className="auth-stage-heading">
          <p className="auth-eyebrow">A space for things in motion</p>
          <h1>Ideas don’t<br />stand still<span>.</span></h1>
          <p>Give yours a little room to move.</p>
        </div>
        <MotionPoster />
        <footer className="auth-stage-footer"><span>Compose. Animate. Make it yours.</span><span>l8 / Motion studio</span></footer>
      </m.section>
      <m.section {...reveal} className="auth-entry" aria-label="Your studio account">
        <div className="auth-entry-top"><span>Your next frame starts here.</span><span className="auth-entry-mark" aria-hidden="true">↗</span></div>
        <div className="auth-entry-content">{children}</div>
        <footer className="auth-entry-footer"><span>Built for your creative flow.</span><span>l8 editor</span></footer>
      </m.section>
    </main>
  );
}
