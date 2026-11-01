import { useInlineSlider } from "./hooks/use-inline-slider";

import { Button } from "@/components/ui/button";

import { TOUCH_GESTURE_CLASS } from "@/lib/touch";
import { cn } from "@/lib/utils";
import { motion } from "motion/react";

import { SPRING_BOUNCY } from "./lib/range-slider-inline";
import type { InlineSliderProps } from "./types/range-slider-inline";

/** An always-visible inline slider with an inset fill and a thumb that parts
 * around its labels, keeping their text readable as the handle passes them. */
export function InlineSlider({
  label,
  format = String,
  showTicks = true,
  className,
  ...options
}: InlineSliderProps) {
  const {
    reduce,
    current,
    trackProps,
    sliderProps,
    labelRef,
    readoutRef,
    dragging,
    handleX,
    fillX,
    stemOpacity,
    capTop,
    capBottom,
    ticks,
    endGesture,
    onPointerDown,
    onPointerMove,
    onKeyDown,
  } = useInlineSlider({ label, format, showTicks, className, ...options });

  return (
    <div
      {...trackProps}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endGesture}
      onPointerCancel={endGesture}
      onLostPointerCapture={endGesture}
      className={cn(
        "relative h-10 w-full touch-none select-none overflow-hidden rounded-lg bg-muted",
        TOUCH_GESTURE_CLASS,
        options.disabled ? "pointer-events-none opacity-50" : "cursor-grab active:cursor-grabbing",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-[2px] inset-y-0 overflow-hidden rounded-lg"
      >
        <motion.div className="absolute inset-0 rounded-lg bg-foreground/15" style={{ x: fillX }} />
      </div>
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 text-foreground">
        <span
          ref={labelRef}
          className="absolute left-5 top-1/2 max-w-[40%] -translate-y-1/2 truncate text-sm font-medium leading-5"
        >
          {label}
        </span>
        <span
          ref={readoutRef}
          className="absolute right-5 top-1/2 max-w-[40%] -translate-y-1/2 truncate text-[13px] font-semibold leading-[18px] tracking-tight tabular-nums"
        >
          {format(current)}
        </span>
        {ticks.map((left) => (
          <span
            key={left}
            className="absolute top-1/2 size-1 -translate-y-1/2 rounded-full bg-foreground/25"
            style={{ left }}
          />
        ))}
      </div>
      <motion.div
        aria-hidden="true"
        animate={reduce ? undefined : { scaleY: dragging ? 1.35 : 1 }}
        transition={SPRING_BOUNCY}
        className="pointer-events-none absolute left-0 top-2 h-6 w-1 text-foreground"
        style={{ x: handleX }}
      >
        <motion.span
          className="absolute top-0 size-1 rounded-full bg-current"
          style={{ y: reduce ? 0 : capTop }}
        />
        <motion.span
          className="absolute inset-y-0 w-1 rounded-full bg-current"
          style={{ opacity: stemOpacity }}
        />
        <motion.span
          className="absolute bottom-0 size-1 rounded-full bg-current"
          style={{ y: reduce ? 0 : capBottom }}
        />
      </motion.div>
      <Button
        variant="ghost"
        type="button"
        {...sliderProps}
        onKeyDown={onKeyDown}
        className="absolute inset-0 cursor-inherit touch-none rounded-lg border-0 outline-none"
      />
    </div>
  );
}
export type { InlineSliderProps } from "./types/range-slider-inline";
