"use client";

import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { ASCII_SETS } from "./lib/loader";
import { Ascii } from "./loader/Ascii";
import { Bars } from "./loader/Bars";
import { Comet } from "./loader/Comet";
import { Dither } from "./loader/Dither";
import { DotMatrix } from "./loader/DotMatrix";
import { Dots } from "./loader/Dots";
import { Helix } from "./loader/Helix";
import { Metaballs } from "./loader/Metaballs";
import { Morph } from "./loader/Morph";
import { Newton } from "./loader/Newton";
import { Percent } from "./loader/Percent";
import { Scramble } from "./loader/Scramble";
import { Spinner } from "./loader/Spinner";
import type { LoaderProps } from "./types/loader";

export function Loader({
  variant = "spinner",
  size = 32,
  speed = 1,
  label = "Loading",
  className,
}: LoaderProps) {
  const reduce = useReducedMotion() ?? false;

  return (
    <span
      role="status"
      aria-label={label}
      className={cn("inline-flex items-center justify-center text-foreground", className)}
    >
      {variant === "spinner" && <Spinner size={size} speed={speed} reduce={reduce} />}
      {variant === "dots" && <Dots size={size} speed={speed} reduce={reduce} />}
      {variant === "bars" && <Bars size={size} speed={speed} reduce={reduce} />}
      {variant === "dot-matrix" && <DotMatrix size={size} speed={speed} reduce={reduce} />}
      {variant === "dither" && <Dither size={size} speed={speed} reduce={reduce} />}
      {ASCII_SETS[variant] && (
        <Ascii frames={ASCII_SETS[variant]} size={size} speed={speed} reduce={reduce} />
      )}
      {variant === "morph" && <Morph size={size} speed={speed} reduce={reduce} />}
      {variant === "comet" && <Comet size={size} speed={speed} reduce={reduce} />}
      {variant === "scramble" && <Scramble size={size} speed={speed} reduce={reduce} />}
      {variant === "metaballs" && <Metaballs size={size} speed={speed} reduce={reduce} />}
      {variant === "newton" && <Newton size={size} speed={speed} reduce={reduce} />}
      {variant === "helix" && <Helix size={size} speed={speed} reduce={reduce} />}
      {variant === "percent" && <Percent size={size} speed={speed} reduce={reduce} />}
      <span className="sr-only">{label}</span>
    </span>
  );
}
export type { LoaderProps, LoaderVariant } from "./types/loader";
