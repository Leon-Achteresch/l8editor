import { useEffect, useRef } from "react";

const QUIETEST_DB = -60;

export function useRecordingLevel(stream: MediaStream) {
  const meter = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const context = new AudioContext();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let frame = 0;
    const draw = () => {
      analyser.getFloatTimeDomainData(samples);
      const peak = samples.reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);
      const level = Math.max(0, 1 - 20 * Math.log10(Math.max(peak, 1e-6)) / QUIETEST_DB);
      if (meter.current) {
        meter.current.style.setProperty("--level", String(Math.min(1, level)));
        meter.current.dataset.loud = String(peak > 0.95);
      }
      frame = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(frame); source.disconnect(); void context.close(); };
  }, [stream]);
  return meter;
}
