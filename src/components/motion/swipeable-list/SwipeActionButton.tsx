import type { SwipeActionButtonProps } from "@/components/motion/types/swipe-action-button";

import { IconButton } from "@/components/interaction/IconButton";
import { cn } from "@/lib/utils";
import { ACTION_TONE_CLASS } from "../lib/swipeable-list";

export function SwipeActionButton({
  action,
  actionWidth,
  side,
  focusable,
  onAction,
  className,
}: SwipeActionButtonProps) {
  return (
    <IconButton
      variant="ghost"
      type="button"
      disabled={action.disabled}
      tabIndex={focusable ? 0 : -1}
      onClick={() => onAction(action, side)}
      className={cn(
        "group flex h-full shrink-0 items-center justify-center outline-none",
        "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
        "disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
      style={{ width: actionWidth }}
      title={typeof action.label === "string" ? action.label : "Action"}
      tooltip={typeof action.label === "string" ? action.label : "Action"}
      icon={
        <>
          <span
            className={cn(
              "grid h-9 w-9 place-items-center rounded-full transition-[background-color,color,transform] duration-150 group-hover:bg-background group-active:scale-95",
              ACTION_TONE_CLASS[action.tone ?? "neutral"],
            )}
          >
            {action.icon}
          </span>
          <span className="sr-only">{action.label}</span>
        </>
      }
    />
  );
}
