import type { SwipeableListRowProps } from "@/components/motion/types/swipeable-list-row";

import { animate, useMotionValue, type PanInfo } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useCallback, useEffect, useId, useRef, type KeyboardEvent } from "react";
import {
  CLOSE_DISTANCE_RATIO,
  CLOSE_VELOCITY,
  FLING_DISTANCE,
  OPEN_DISTANCE_RATIO,
  OPEN_VELOCITY,
  ROW_SETTLE,
  clampReleaseVelocity,
  isActionableSide,
} from "../lib/swipeable-list";
import type { SwipeAction, SwipeSide } from "../types/swipeable-list";

export function useSwipeableListRow({
  item,
  actionWidth,
  revealThreshold,
  openValue,
  setOpenValue,
  closeOnAction,
  onAction,
}: Pick<
  SwipeableListRowProps,
  | "item"
  | "actionWidth"
  | "revealThreshold"
  | "openValue"
  | "setOpenValue"
  | "closeOnAction"
  | "onAction"
>) {
  const reduce = useReducedMotion();
  const railId = useId();
  const railRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  // Set when the keyboard opens a side, so focus follows into its actions once
  // the rail stops being inert.
  const focusActions = useRef(false);
  const x = useMotionValue(0);
  const animationRef = useRef<{ stop: () => void } | null>(null);
  const commandedTargetRef = useRef(0);
  const leftActions = item.leftActions ?? [];
  const rightActions = item.rightActions ?? [];
  const leftWidth = leftActions.length * actionWidth;
  const rightWidth = rightActions.length * actionWidth;
  const openSide = openValue?.id === item.id ? openValue.side : null;
  const targetX = openSide === "left" ? leftWidth : openSide === "right" ? -rightWidth : 0;

  const settleX = useCallback(
    (nextX: number, velocity = 0) => {
      commandedTargetRef.current = nextX;
      animationRef.current?.stop();

      if (reduce) {
        x.set(nextX);
        return;
      }

      animationRef.current = animate(x, nextX, {
        ...ROW_SETTLE,
        velocity: clampReleaseVelocity(velocity),
        onComplete: () => x.set(nextX),
      });
    },
    [reduce, x],
  );

  useEffect(() => {
    return () => animationRef.current?.stop();
  }, []);

  useEffect(() => {
    if (commandedTargetRef.current === targetX) {
      return;
    }

    settleX(targetX);
  }, [settleX, targetX]);

  const getTargetX = useCallback(
    (side: SwipeSide | null) => (side === "left" ? leftWidth : side === "right" ? -rightWidth : 0),
    [leftWidth, rightWidth],
  );

  const snapTo = useCallback(
    (side: SwipeSide | null, velocity = 0) => {
      setOpenValue(side ? { id: item.id, side } : null);
      settleX(getTargetX(side), velocity);
    },
    [getTargetX, item.id, setOpenValue, settleX],
  );

  const onDragStart = useCallback(() => {
    animationRef.current?.stop();

    if (openValue && openValue.id !== item.id) {
      setOpenValue(null);
    }
  }, [item.id, openValue, setOpenValue]);

  const onDragEnd = useCallback(
    (_: PointerEvent, info: PanInfo) => {
      const velocity = info.velocity.x;
      const latest = x.get();
      const leftOpenThreshold = Math.max(revealThreshold, leftWidth * OPEN_DISTANCE_RATIO);
      const rightOpenThreshold = Math.max(revealThreshold, rightWidth * OPEN_DISTANCE_RATIO);

      if (openSide === "left") {
        if (latest < leftWidth * CLOSE_DISTANCE_RATIO || velocity < -CLOSE_VELOCITY) {
          snapTo(null, velocity);
          return;
        }

        snapTo("left", velocity);
        return;
      }

      if (openSide === "right") {
        if (Math.abs(latest) < rightWidth * CLOSE_DISTANCE_RATIO || velocity > CLOSE_VELOCITY) {
          snapTo(null, velocity);
          return;
        }

        snapTo("right", velocity);
        return;
      }

      if (
        isActionableSide(latest, leftWidth) &&
        (latest > leftOpenThreshold || (velocity > OPEN_VELOCITY && latest > FLING_DISTANCE))
      ) {
        snapTo("left", velocity);
        return;
      }

      if (
        isActionableSide(latest, rightWidth) &&
        (latest < -rightOpenThreshold || (velocity < -OPEN_VELOCITY && latest < -FLING_DISTANCE))
      ) {
        snapTo("right", velocity);
        return;
      }

      snapTo(null, velocity);
    },
    [leftWidth, openSide, revealThreshold, rightWidth, snapTo, x],
  );

  const handleAction = useCallback(
    (action: SwipeAction, side: SwipeSide) => {
      action.onClick?.(item);
      onAction?.({ item, action, side });

      if (closeOnAction) {
        // The rail turns inert as the row closes; keep focus on the row.
        if (railRef.current?.contains(document.activeElement)) toggleRef.current?.focus();
        snapTo(null);
      }
    },
    [closeOnAction, item, onAction, snapTo],
  );

  useEffect(() => {
    if (!openSide || !focusActions.current) return;
    focusActions.current = false;
    railRef.current
      ?.querySelector<HTMLButtonElement>(`[data-side="${openSide}"] button:not(:disabled)`)
      ?.focus();
  }, [openSide]);

  const hasActions = leftWidth > 0 || rightWidth > 0;
  const openFromKeyboard = (side: SwipeSide) => {
    if ((side === "left" ? leftWidth : rightWidth) === 0) return;
    focusActions.current = true;
    snapTo(side);
  };

  // Keyboard stand-in for the swipe: the arrow keys move the row the way a
  // swipe would, Enter or Space opens the trailing actions, and Escape closes.
  const onToggleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      if (openSide === "left") snapTo(null);
      else openFromKeyboard("right");
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      if (openSide === "right") snapTo(null);
      else openFromKeyboard("left");
    } else if (event.key === "Escape" && openSide) {
      event.preventDefault();
      snapTo(null);
    }
  };

  const onRailKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    toggleRef.current?.focus();
    snapTo(null);
  };
  return {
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
  };
}
