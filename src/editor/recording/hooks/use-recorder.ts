import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useRecordingStore } from "@/stores/recording-store";
import { recordingError } from "../lib/recording-error";
import { closeMicrophone, openMicrophone, saveRecording } from "../lib/recording-source";
import type { RecorderOptions, RecorderPhase, RecordingPlace } from "../types/recording";

const LONGEST_MS = 30 * 60 * 1000;
const JUMP_BACK_SECONDS = 0.5;
const NO_PICTURE = "Das Video lässt sich gerade nicht abspielen. Nimm ohne „Video dabei abspielen“ auf.";

export function useRecorder({ comp, time, playAlong, playing, rolling, clock, execute, onPlay, onStop }: RecorderOptions) {
  const [phase, setPhase] = useState<RecorderPhase>("idle");
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [startedAt, setStartedAt] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const microphone = useRef<MediaStream | null>(null);
  const limit = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mounted = useRef(true);
  const discard = useRef(false);
  const keepsSound = phase === "recording" || phase === "saving";
  const setRecording = useRecordingStore((state) => state.setRecording);
  useEffect(() => {
    if (!keepsSound) return;
    setRecording(true);
    return () => setRecording(false);
  }, [keepsSound, setRecording]);
  const release = () => {
    clearTimeout(limit.current);
    closeMicrophone(microphone.current);
    microphone.current = null;
    recorder.current = null;
    if (mounted.current) setStream(null);
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      discard.current = true;
      if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
      else release();
    };
  }, []);
  const finish = async (parts: Blob[], place: RecordingPlace) => {
    release();
    if (discard.current) { if (mounted.current) setPhase("idle"); return; }
    try {
      if (!parts.some((part) => part.size)) throw new DOMException("", "EncodingError");
      const path = await saveRecording(parts);
      if (!await execute("file.import", { ...place, paths: [path], addToComp: true })) throw new Error(`Die Aufnahme liegt in ${path}, konnte aber nicht eingefügt werden.`);
    } catch (cause) { if (mounted.current) setError(recordingError(cause)); }
    finally { if (mounted.current) setPhase("idle"); }
  };
  const fail = (cause: unknown) => {
    release();
    if (mounted.current) { setError(recordingError(cause)); setPhase("idle"); }
  };
  const record = (place: RecordingPlace) => {
    const source = microphone.current;
    if (!source || recorder.current) return;
    try {
      const parts: Blob[] = [];
      const next = new MediaRecorder(source);
      recorder.current = next;
      next.ondataavailable = (event) => { parts.push(event.data); };
      next.onstop = () => { void finish(parts, place); };
      next.start();
      limit.current = setTimeout(stop, LONGEST_MS);
      setStartedAt(Date.now());
      setPhase("recording");
    } catch (cause) { fail(cause); }
  };
  const start = async () => {
    if (phase !== "idle" || comp === null) return;
    setError(null);
    setPhase("asking");
    discard.current = false;
    const place = { comp, time };
    try {
      microphone.current = await openMicrophone();
      if (!mounted.current || discard.current) { release(); return; }
      setStream(microphone.current);
      if (!playAlong) { record(place); return; }
      setPhase("cueing");
      onPlay();
    } catch (cause) { fail(cause); }
  };
  const stop = () => {
    if (!recorder.current || recorder.current.state === "inactive") return;
    setPhase("saving");
    recorder.current.stop();
    if (playAlong) onStop();
  };
  const cancel = () => {
    discard.current = true;
    if (recorder.current && recorder.current.state !== "inactive") recorder.current.stop();
    else { release(); setPhase("idle"); }
    if (playAlong) onStop();
  };
  const followPicture = useEffectEvent(() => {
    if (!playAlong) return;
    if (phase === "cueing") {
      const at = clock.getTime();
      if (rolling && at !== null && comp !== null) record({ comp, time: at });
      else if (!playing) fail(new Error(NO_PICTURE));
      return;
    }
    if (phase !== "recording") return;
    if (!playing) { stop(); return; }
    if (rolling && recorder.current?.state === "paused") recorder.current.resume();
    if (!rolling && recorder.current?.state === "recording") recorder.current.pause();
  });
  useEffect(() => { followPicture(); }, [phase, playing, rolling]);
  useEffect(() => phase === "cueing" ? clock.subscribe(() => followPicture()) : undefined, [phase, clock]);
  const stopAtLoop = useEffectEvent(stop);
  useEffect(() => {
    if (phase !== "recording" || !playAlong) return;
    let last = clock.getTime() ?? 0;
    return clock.subscribe(() => {
      const now = clock.getTime();
      if (now === null) return;
      if (now < last - JUMP_BACK_SECONDS) stopAtLoop();
      last = now;
    });
  }, [phase, playAlong, clock]);
  return { phase, stream, startedAt, error, start, stop, cancel };
}
