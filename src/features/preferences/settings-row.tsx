import { motion } from "motion/react";
import { EASE_OUT } from "@/lib/ease";
import type { SettingsRowProps } from "./types/settings-row";

export function SettingsRow({ ref, highlighted, title, description, control, children }: SettingsRowProps) {
  return <div ref={ref} className="settings-row" data-highlighted={highlighted || undefined}>
    <div className="settings-row-text"><strong>{title}</strong>{description && <span>{description}</span>}</div>
    {control && <div className="settings-row-control">{control}</div>}
    {children && <motion.div className="settings-row-detail" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2, ease: EASE_OUT }}>{children}</motion.div>}
  </div>;
}
