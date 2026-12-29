import { memo, useEffect, useRef } from "react";
import { useElementWidth } from "../timeline/hooks/use-element-width";
import { useWaveform } from "./hooks/use-waveform";
import { waveformColumns } from "./lib/waveform-peaks";
import type { ClipWaveformProps } from "./types/waveform";
import "./waveform.css";

const COLUMN_PIXELS = 2;
const MAX_COLUMNS = 4000;

export const WaveformCanvas = memo(function WaveformCanvas({ clip, duration, paused }: ClipWaveformProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = useElementWidth(canvas);
  const waveform = useWaveform(clip, paused);
  const { in: start, out: end, start: offset, stretch } = clip;
  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !waveform || width <= 0) return;
    const columns = Math.min(MAX_COLUMNS, Math.max(1, Math.floor(width / COLUMN_PIXELS)));
    const height = Math.max(1, element.clientHeight);
    element.width = columns * COLUMN_PIXELS;
    element.height = height;
    waveformColumns(waveform, { in: start, out: end, start: offset, stretch }, Math.max(0, start), Math.min(duration, end), columns).forEach(([low, high], column) => {
      const top = (1 - high) / 2 * height;
      context.fillRect(column * COLUMN_PIXELS, top, COLUMN_PIXELS - 0.5, Math.max(1, (high - low) / 2 * height));
    });
  }, [waveform, width, start, end, offset, stretch, duration]);
  return <canvas ref={canvas} className="clip-waveform" data-half={!clip.audioOnly} aria-hidden="true" />;
});
