import { useId } from "react";
import type { Scene3dSectionProps } from "./types/scene3d";

export function Scene3dSection({ title, hint, children }: Scene3dSectionProps) {
  const id = useId();
  return <section className="scene3d-section" aria-labelledby={id}>
    <header><h3 id={id}>{title}</h3>{hint && <small>{hint}</small>}</header>
    {children}
  </section>;
}
