import { m } from "motion/react";
import { BrandLogo } from "@/brand/BrandLogo";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { AuthShellProps } from "./types/auth-shell";
import "./auth.css";

export function AuthShell({ children }: AuthShellProps) {
  const { reveal } = useMotionFeedback();
  return (
    <main className="auth-shell">
      <header className="auth-header">
        <a className="auth-brand" href="/" aria-label="l8 editor home">
          <BrandLogo compact />
          <span aria-hidden="true">l8 editor</span>
        </a>
        <span className="auth-header-note">Independent motion.</span>
      </header>
      <m.section {...reveal} className="auth-entry" aria-label="Your studio account">
        <div className="auth-entry-content">{children}</div>
      </m.section>
      <footer className="auth-footer"><span>Compose. Animate. Make it yours.</span><span>l8 / Motion studio</span></footer>
    </main>
  );
}
