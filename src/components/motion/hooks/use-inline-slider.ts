import type { KeyboardEvent } from "react";
import { capturePointer } from "@/lib/touch";
import { SPRING_GLIDE } from "@/lib/ease";
import { useSlider } from "@/hooks/use-slider";
import { snapSliderValue } from "@/lib/slider";
import { releasePointer } from "@/lib/touch";

import { animate, useMotionValue, useTransform } from "motion/react";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import {
  type PointerEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  HANDLE_END_INSET,
  HANDLE_START,
  mapBetweenStops,
  nearestStop,
  STOP_COUNT,
  TEXT_INSET,
} from "../lib/range-slider-inline";
import type { InlineSliderProps } from "../types/range-slider-inline";

export function useInlineSlider({
  label,
  format = String,
  showTicks = true,
  className: _className,
  ...options
}: InlineSliderProps) {
  const reduce = useReducedMotion();
  const step = options.step && options.step > 0 ? options.step : 1;
  const precision = step.toFixed(6).replace(/0+$/, "").split(".")[1]?.length ?? 0;
  const { current, min, max, commit, trackProps, sliderProps } = useSlider({
    ...options,
    step: 10 ** -precision,
    "aria-label": options["aria-label"] ?? label,
    formatValueText: options.formatValueText ?? format,
  });
  const labelRef = useRef<HTMLSpanElement>(null);
  const readoutRef = useRef<HTMLSpanElement>(null);
  const [geometry, setGeometry] = useState({
    width: 292,
    labelWidth: 22,
    readoutWidth: 24,
  });
  const [dragging, setDragging] = useState(false);
  const dragFrame = useRef<number | null>(null);
  const pendingDragValue = useRef<number | null>(null);
  const gesture = useRef<{
    id: number;
    left: number;
    offset: number;
    x: number;
  } | null>(null);

  useLayoutEffect(() => {
    const track = trackProps.ref.current;
    const labelElement = labelRef.current;
    const readout = readoutRef.current;
    if (!track || !labelElement || !readout) return;
    const measure = () => {
      const width = track.getBoundingClientRect().width;
      if (!width) return;
      const next = {
        width,
        labelWidth: labelElement.getBoundingClientRect().width,
        readoutWidth: readout.getBoundingClientRect().width,
      };
      setGeometry((previous) =>
        previous.width === next.width &&
        previous.labelWidth === next.labelWidth &&
        previous.readoutWidth === next.readoutWidth
          ? previous
          : next,
      );
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    observer.observe(labelElement);
    observer.observe(readout);
    return () => observer.disconnect();
  }, [trackProps.ref]);

  // Each stop owns both a value and a physical position. As in RangeSlider,
  // the stops span the entire track at even intervals; text only affects
  // whether a marker is painted, never whether its stop remains interactive.
  const endX = Math.max(HANDLE_START, geometry.width - HANDLE_END_INSET);
  const stops = useMemo(() => {
    const values = [
      ...new Set(
        Array.from({ length: STOP_COUNT }, (_, index) =>
          snapSliderValue(min + (index / (STOP_COUNT - 1)) * (max - min), min, max, step),
        ),
      ),
    ];
    return values.map((value, index) => ({
      value,
      x:
        values.length === 1
          ? HANDLE_START
          : HANDLE_START + (index / (values.length - 1)) * (endX - HANDLE_START),
    }));
  }, [min, max, step, endX]);
  const restingX = mapBetweenStops(stops, current, "value", "x");
  // One motion value owns the thumb for the entire gesture. Pointer movement
  // writes pixels directly; only release/click/keyboard changes use a spring.
  // Never derive dragging pixels from a rounded value or swap to a lagging spring.
  const handleX = useMotionValue(restingX);
  const restingTarget = useRef(restingX);
  const settleTo = useCallback(
    (x: number) => {
      restingTarget.current = x;
      handleX.jump(handleX.get());
      if (reduce) handleX.jump(x);
      else animate(handleX, x, { type: "spring", ...SPRING_GLIDE });
    },
    [handleX, reduce],
  );
  useLayoutEffect(() => {
    if (gesture.current || restingTarget.current === restingX) return;
    settleTo(restingX);
  }, [restingX, settleTo]);
  useEffect(
    () => () => {
      handleX.stop();
      if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    },
    [handleX],
  );
  const fillRight = useTransform(handleX, (x) => (x >= endX ? geometry.width - 2 : x + 8));
  // Slide a fixed-size fill inside the inset clipping window. The labels and
  // dots stay above it, and only transforms animate.
  const fillX = useTransform(fillRight, (right) => right - geometry.width + 2);
  // Part progressively over six pixels at each text edge instead of
  // toggling the stem on/off in a single pointer frame. The thumb uses the
  // same two-dot treatment across both the label and numeric readout.
  const split = useTransform(handleX, (x) => {
    const overlap = (start: number, end: number) =>
      Math.max(0, Math.min(1, (x + 4 - start) / 6, (end - x) / 6));
    return Math.max(
      overlap(TEXT_INSET, TEXT_INSET + geometry.labelWidth),
      overlap(geometry.width - TEXT_INSET - geometry.readoutWidth, geometry.width - TEXT_INSET),
    );
  });
  const stemOpacity = useTransform(split, (amount) => 1 - amount);
  const capTop = useTransform(split, (amount) => -amount);
  const capBottom = useTransform(split, (amount) => amount);
  const labelBounds = { start: TEXT_INSET, end: TEXT_INSET + geometry.labelWidth };
  const readoutBounds = {
    start: geometry.width - TEXT_INSET - geometry.readoutWidth,
    end: geometry.width - TEXT_INSET,
  };
  const overlapsText = (x: number, bounds: { start: number; end: number }) =>
    x + 2 >= bounds.start && x - 2 <= bounds.end;
  const ticks = showTicks
    ? stops
        .map((stop) => stop.x)
        .filter((x) => !overlapsText(x, labelBounds) && !overlapsText(x, readoutBounds))
    : [];

  const queueDragCommit = (value: number) => {
    pendingDragValue.current = value;
    if (dragFrame.current !== null) return;
    dragFrame.current = requestAnimationFrame(() => {
      dragFrame.current = null;
      if (pendingDragValue.current !== null) commit(pendingDragValue.current);
      pendingDragValue.current = null;
    });
  };

  const cancelDragCommit = () => {
    if (dragFrame.current !== null) cancelAnimationFrame(dragFrame.current);
    dragFrame.current = null;
    pendingDragValue.current = null;
  };

  const endGesture = (event: PointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId) return;
    // Clear before releasing capture: its lost-capture event must not commit twice.
    gesture.current = null;
    cancelDragCommit();
    setDragging(false);
    if (!options.disabled && geometry.width > 0) {
      const x = event.type === "pointerup" ? event.clientX - active.left - active.offset : active.x;
      const stop = nearestStop(stops, x);
      commit(stop.value);
      settleTo(options.value === undefined ? stop.x : restingX);
    } else {
      settleTo(restingX);
    }
    releasePointer(event.currentTarget, event.pointerId);
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (options.disabled || event.button !== 0 || gesture.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    event.preventDefault();
    const pointerX = event.clientX - rect.left;
    const thumbX = handleX.get();
    // Grabbing the thumb preserves the exact grab point. A track click
    // waits for release, so it glides to a dot without an intermediate jump.
    const offset = Math.abs(pointerX - thumbX - 2) <= 12 ? pointerX - thumbX : 2;
    gesture.current = { id: event.pointerId, left: rect.left, offset, x: thumbX };
    setDragging(true);
    handleX.stop();
    cancelDragCommit();
    capturePointer(event.currentTarget, event.pointerId);
    event.currentTarget
      .querySelector<HTMLButtonElement>("[role=slider]")
      ?.focus({ preventScroll: true });
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const active = gesture.current;
    if (!active || active.id !== event.pointerId || options.disabled) return;
    const x = Math.min(endX, Math.max(HANDLE_START, event.clientX - active.left - active.offset));
    active.x = x;
    handleX.set(x);
    // Use the same piecewise map as the resting stops, so value and
    // position agree throughout the drag.
    queueDragCommit(mapBetweenStops(stops, x, "x", "value"));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (options.disabled) return;
    const next = {
      ArrowRight: stops.find((stop) => stop.value > current)?.value ?? max,
      ArrowUp: stops.find((stop) => stop.value > current)?.value ?? max,
      ArrowLeft: stops.findLast((stop) => stop.value < current)?.value ?? min,
      ArrowDown: stops.findLast((stop) => stop.value < current)?.value ?? min,
      Home: min,
      End: max,
      PageUp: max,
      PageDown: min,
    }[event.key];
    if (next !== undefined) {
      event.preventDefault();
      commit(next);
    }
  };
  return {
    onPointerDown,
    onPointerMove,
    onKeyDown,
    reduce,
    current,
    min,
    max,
    commit,
    trackProps,
    sliderProps,
    labelRef,
    readoutRef,
    dragging,
    setDragging,
    gesture,
    endX,
    stops,
    handleX,
    fillX,
    stemOpacity,
    capTop,
    capBottom,
    ticks,
    queueDragCommit,
    cancelDragCommit,
    endGesture,
  };
}
