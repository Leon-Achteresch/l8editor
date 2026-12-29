import { useRecordingLevel } from "./hooks/use-recording-level";
import type { RecorderMeterProps } from "./types/recording";

export function RecorderMeter({ stream }: RecorderMeterProps) {
  const meter = useRecordingLevel(stream);
  return <div ref={meter} className="recorder-meter" aria-hidden="true"><i /></div>;
}
