import { encodeWav } from "@/editor/recording/lib/encode-wav";
import { recordingError } from "@/editor/recording/lib/recording-error";
import { closeMicrophone, decodeRecording, openMicrophone } from "@/editor/recording/lib/recording-source";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { EMPTY_DRAFT } from "../../lib/studio-drafts";
import { draftKey, withDraft } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import type { VoiceGoal, VoiceRetry, VoiceSession } from "../types/voice";
import { dictate, lacksSpeechModel, prepareDictation, stopDictation } from "./dictation-client";
import { isSilent } from "./is-silent";
import { withSpokenText } from "./spoken-text";
import { SILENT_VOICE, useVoiceStore } from "./voice-store";

export const LONGEST_MS = 5 * 60 * 1000;
export const NOTHING_HEARD = "Nichts gehört. Sprich etwas lauter oder prüfe dein Mikrofon.";
export const RECORDING_FULL = "Nach 5 Minuten endet die Aufnahme. Dein Text steht im Feld.";
const FAILED = "Die Sprache ließ sich nicht erkennen.";
const SPEECH_RATE = 16_000;

const show = useVoiceStore.setState;
let current: VoiceSession | null = null;

function release(session: VoiceSession) {
  clearTimeout(session.limit);
  closeMicrophone(session.stream);
  session.stream = null;
  session.recorder = null;
}

function end(patch: Partial<typeof SILENT_VOICE> = {}) {
  current = null;
  show({ ...SILENT_VOICE, ...patch });
}

function fail(session: VoiceSession, message: string, retry: VoiceRetry) {
  release(session);
  if (current !== session) return;
  end({ draft: session.draft, problem: { message, retry } });
  if (retry === "recognise") current = session;
}

function deliver({ draft: key, goal, full }: VoiceSession, spoken: string) {
  const active = draftKey(useStudioStore.getState()) === key;
  useStudioStore.setState((state) => {
    const draft = (active ? state.draft : state.drafts[key]) ?? EMPTY_DRAFT;
    return withDraft(state, key, { ...draft, text: withSpokenText(draft.text, spoken) });
  });
  end({ draft: key, sendWanted: active && goal === "send" });
  if (full) toast.info(RECORDING_FULL);
}

async function recognise(session: VoiceSession, wav: Uint8Array) {
  session.wav = wav;
  show({ phase: "recognising", stream: null, problem: null });
  try {
    const spoken = await dictate(session.id, wav);
    if (current !== session) return;
    if (spoken) deliver(session, spoken);
    else fail(session, NOTHING_HEARD, "speak");
  } catch (cause) {
    if (current !== session) return;
    if (lacksSpeechModel(cause)) show({ phase: "model" });
    else fail(session, errorMessage(cause, FAILED), "recognise");
  }
}

async function finishRecording(session: VoiceSession, parts: Blob[]) {
  release(session);
  if (current !== session) return;
  show({ phase: "recognising", stream: null });
  try {
    if (!parts.some((part) => part.size)) { fail(session, NOTHING_HEARD, "speak"); return; }
    const samples = await decodeRecording(parts, SPEECH_RATE);
    if (current !== session) return;
    if (isSilent(samples, SPEECH_RATE)) fail(session, NOTHING_HEARD, "speak");
    else await recognise(session, encodeWav(samples, SPEECH_RATE));
  } catch (cause) { fail(session, recordingError(cause), "speak"); }
}

export async function startVoice() {
  const { phase, draft: waiting } = useVoiceStore.getState();
  const draft = draftKey(useStudioStore.getState());
  if (phase !== "idle" && (phase !== "model" || waiting === draft)) return;
  const session: VoiceSession = { id: crypto.randomUUID(), draft, goal: "text", full: false, stream: null, recorder: null, limit: undefined, wav: null };
  current = session;
  show({ ...SILENT_VOICE, phase: "asking", draft });
  try {
    session.stream = await openMicrophone();
    if (current !== session) { release(session); return; }
    const parts: Blob[] = [];
    const recorder = new MediaRecorder(session.stream);
    session.recorder = recorder;
    recorder.ondataavailable = ({ data }) => { parts.push(data); };
    recorder.onstop = () => { void finishRecording(session, parts); };
    recorder.start();
    prepareDictation();
    session.limit = setTimeout(() => { session.full = true; finishVoice("text"); }, LONGEST_MS);
    show({ phase: "listening", stream: session.stream, startedAt: Date.now() });
  } catch (cause) { fail(session, recordingError(cause), "speak"); }
}

export function finishVoice(goal: VoiceGoal) {
  if (!current?.recorder || current.recorder.state === "inactive") return;
  current.goal = goal;
  show({ phase: "recognising", stream: null });
  current.recorder.stop();
}

export function cancelVoice() {
  const session = current;
  const { phase } = useVoiceStore.getState();
  end();
  if (!session) return;
  if (session.recorder && session.recorder.state !== "inactive") session.recorder.stop();
  release(session);
  if (phase === "recognising") stopDictation(session.id);
}

export function recogniseAgain() {
  const session = current;
  if (!session?.wav) return;
  session.id = crypto.randomUUID();
  void recognise(session, session.wav);
}

export function leaveVoice() {
  const { phase } = useVoiceStore.getState();
  if (phase === "asking") cancelVoice();
  else if (phase === "listening") finishVoice("text");
  else if (current) current.goal = "text";
}
