import { memo } from "react";
import { equalIcon } from "./lib/equal-icon";
import type { IconGraphicProps } from "./types/icon-graphic";

export const IconGraphic = memo(function IconGraphic({ icon }: IconGraphicProps) {
  return <span aria-hidden="true" className="inline-flex">{icon}</span>;
}, (previous, next) => equalIcon(previous.icon, next.icon));
