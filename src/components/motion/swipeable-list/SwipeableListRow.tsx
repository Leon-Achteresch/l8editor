import { useSwipeableListRow } from "../hooks/use-swipeable-list-row";
import type { SwipeableListRowProps } from "@/components/motion/types/swipeable-list-row";

import { IconButton } from "@/components/interaction/IconButton";
import { TOUCH_GESTURE_CONTENT_CLASS } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { Ellipsis } from "lucide-react";
import { motion } from "motion/react";

import { SwipeActionButton } from "./SwipeActionButton";

export function SwipeableListRow({
  item,
  actionWidth,
  revealThreshold,
  openValue,
  setOpenValue,
  closeOnAction,
  onAction,
  classNames,
  renderItem,
}: SwipeableListRowProps) {
  const {
    railId,
    railRef,
    toggleRef,
    x,
    leftActions,
    rightActions,
    leftWidth,
    rightWidth,
    openSide,
    snapTo,
    onDragStart,
    onDragEnd,
    handleAction,
    hasActions,
    openFromKeyboard,
    onToggleKeyDown,
    onRailKeyDown,
  } = useSwipeableListRow({
    item,
    actionWidth,
    revealThreshold,
    openValue,
    setOpenValue,
    closeOnAction,
    onAction,
  });

  const defaultContent = (
    <div className="flex min-w-0 items-center gap-3">
      {item.leading ? (
        <div className={cn("shrink-0", classNames?.leading)}>{item.leading}</div>
      ) : null}
      <div className={cn("min-w-0 flex-1", classNames?.content)}>
        {item.title ? (
          <div className={cn("truncate text-sm font-medium text-foreground", classNames?.title)}>
            {item.title}
          </div>
        ) : null}
        {item.description ? (
          <div
            className={cn("mt-0.5 truncate text-xs text-muted-foreground", classNames?.description)}
          >
            {item.description}
          </div>
        ) : null}
      </div>
      {item.meta ? (
        <div className={cn("shrink-0 text-xs font-medium text-muted-foreground", classNames?.meta)}>
          {item.meta}
        </div>
      ) : null}
    </div>
  );

  return (
    <div
      className={cn(
        "relative isolate overflow-hidden rounded-2xl bg-muted",
        item.disabled && "opacity-60",
        classNames?.item,
      )}
    >
      <div
        ref={railRef}
        id={railId}
        aria-hidden={!openSide}
        inert={!openSide}
        onKeyDown={onRailKeyDown}
        className={cn("absolute inset-0 z-0 flex overflow-hidden rounded-2xl", classNames?.rail)}
      >
        <div data-side="left" className="flex h-full overflow-hidden rounded-l-2xl">
          {leftActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === "left"}
              onAction={handleAction}
              side="left"
            />
          ))}
        </div>
        <div data-side="right" className="ml-auto flex h-full overflow-hidden rounded-r-2xl">
          {rightActions.map((action) => (
            <SwipeActionButton
              key={action.id}
              action={action}
              actionWidth={actionWidth}
              className={classNames?.action}
              focusable={openSide === "right"}
              onAction={handleAction}
              side="right"
            />
          ))}
        </div>
      </div>

      <motion.div
        drag={item.disabled ? false : "x"}
        dragConstraints={{ left: -rightWidth, right: leftWidth }}
        dragElastic={0.04}
        dragMomentum={false}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        style={{ x }}
        className={cn(
          // `touch-pan-y`, not `touch-none`: the row owns the horizontal
          // swipe, the page keeps the vertical scroll through it.
          "relative z-10 min-h-[72px] cursor-grab touch-pan-y rounded-2xl border border-border bg-card px-4 py-3 shadow-sm active:cursor-grabbing",
          // The swipe is the row's, but what it carries is the consumer's:
          // selection is only suppressed where the platform runs its own press
          // gestures, so a mouse can still select and copy the row's text.
          TOUCH_GESTURE_CONTENT_CLASS,
          classNames?.surface,
        )}
      >
        {renderItem ? renderItem(item) : (item.content ?? defaultContent)}
        {hasActions && !item.disabled ? (
          <IconButton
            variant="ghost"
            ref={toggleRef}
            type="button"
            aria-expanded={openSide !== null}
            aria-controls={railId}
            onClick={() =>
              openSide ? snapTo(null) : openFromKeyboard(rightWidth > 0 ? "right" : "left")
            }
            onKeyDown={onToggleKeyDown}
            className={cn(
              "sr-only grid place-items-center rounded-full bg-muted text-muted-foreground outline-none",
              "focus-visible:not-sr-only focus-visible:absolute focus-visible:right-3 focus-visible:top-1/2 focus-visible:h-8 focus-visible:w-8 focus-visible:-translate-y-1/2 focus-visible:ring-2 focus-visible:ring-ring",
            )}
            title={typeof item.title === "string" ? `Actions for ${item.title}` : "Show actions"}
            tooltip={typeof item.title === "string" ? `Actions for ${item.title}` : "Show actions"}
            icon={
              <>
                <Ellipsis aria-hidden className="h-4 w-4" />
              </>
            }
          />
        ) : null}
      </motion.div>
    </div>
  );
}
