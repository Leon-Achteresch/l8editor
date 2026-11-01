import { motion } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { EASE_OUT } from "@/lib/ease";
import { Button } from "@/components/ui/button";
import { CommandKeys } from "@/components/motion/command-palette/CommandKeys";
import { commandIcon } from "./lib/command-icon";
import { formatCommandShortcut } from "./lib/command-shortcut";
import type { CommandMenuActionProps } from "./types/command-menu-action";

const ICON_HOVER_OFFSET = 2;

export function CommandMenuAction({ action, onSelect }: CommandMenuActionProps) {
  const { reducedMotion, feedbackDuration, press } = useMotionFeedback();
  const Icon = commandIcon(action.id, action.group);
  return (
    <motion.div
      tabIndex={-1}
      initial="rest"
      animate="rest"
      whileHover={action.disabled || reducedMotion ? undefined : "hover"}
      whileTap={action.disabled ? undefined : press}
      transition={{ duration: feedbackDuration, ease: EASE_OUT }}
    >
      <Button
        className="l8-command-action"
        variant="ghost"
        disabled={action.disabled}
        title={action.reason ?? action.hint}
        onClick={() => onSelect(action.onSelect)}
      >
        <motion.span
          className="l8-command-action-icon"
          aria-hidden="true"
          variants={{ rest: { x: 0 }, hover: { x: ICON_HOVER_OFFSET } }}
          transition={{ duration: feedbackDuration, ease: EASE_OUT }}
        >
          <Icon size={16} strokeWidth={1.75} />
        </motion.span>
        <span>{action.label}</span>
        {action.hint && <CommandKeys hint={formatCommandShortcut(action.hint) ?? action.hint} />}
      </Button>
    </motion.div>
  );
}
