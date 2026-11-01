import { m } from "motion/react";
import { BrandLogo } from "@/brand/BrandLogo";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import type { AuthShellProps } from "./types/auth-shell";
import "./auth.css";

export function AuthShell({ children }: AuthShellProps) {
  const { reveal } = useMotionFeedback();
  return (
    <main className="auth-shell">
      <m.section {...reveal} className="auth-entry" aria-label="Your studio account">
        <div className="auth-entry-content">
          <a className="auth-brand" href="/" aria-label="l8 editor home"><BrandLogo compact /></a>
          {children}
        </div>
      </m.section>
    </main>
  );
}
