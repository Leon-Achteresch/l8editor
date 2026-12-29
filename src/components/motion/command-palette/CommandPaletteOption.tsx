import { motion } from "motion/react";
import { memo } from "react";
import { Button } from "@/components/ui/button";
import { CommandKeys } from "./CommandKeys";
import { CommandMatchText } from "./CommandMatchText";
import type { CommandPaletteOptionProps } from "../types/command-palette-parts";

const HIGHLIGHT_SPRING = { type: "spring", stiffness: 520, damping: 40, mass: 0.6 } as const;

export const CommandPaletteOption = memo(function CommandPaletteOption({ item, index, uid, query, active, reduce, hasIcons, onHover, onSelect }: CommandPaletteOptionProps) {
  const Icon = item.icon;
  return <Button
    variant="ghost"
    type="button"
    id={`${uid}-opt-${index}`}
    role="option"
    tabIndex={-1}
    aria-selected={active}
    aria-disabled={item.disabled || undefined}
    title={item.reason}
    data-index={index}
    className="command-palette-option"
    onMouseMove={active || !onHover ? undefined : () => onHover(item.id)}
    onClick={() => onSelect(item)}
  >
    {active && <motion.span layoutId={`${uid}-active`} className="command-palette-highlight" aria-hidden="true" transition={reduce ? { duration: 0 } : HIGHLIGHT_SPRING} />}
    {Icon ? <Icon aria-hidden="true" /> : hasIcons && <span className="command-palette-icon-gap" aria-hidden="true" />}
    <span className="command-palette-label"><CommandMatchText text={item.label} query={query} />{item.preview}</span>
    {item.badge && <span className="command-palette-badge">{item.badge}</span>}
    {item.disabled && item.reason ? <span className="command-palette-reason">{item.reason}</span> : item.hint && <CommandKeys hint={item.hint} />}
  </Button>;
});
