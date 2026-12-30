import { encodeWav } from "@/editor/recording/lib/encode-wav";
import { recordingError } from "@/editor/recording/lib/recording-error";
import { closeMicrophone, decodeRecording, openMicrophone } from "@/editor/recording/lib/recording-source";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { EMPTY_DRAFT } from "../../lib/studio-drafts";
import { draftKey, withDraft } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import type { VoiceGoal, VoiceRetry, VoiceSession, VoiceState } from "../types/voice";
import { dictate, lacksSpeechModel, prepareDictation, stopDictation } from "./dictation-client";
import { isSilent } from "./is-silent";
import { withSpokenText } from "./spoken-text";
import { SILENT_VOICE, useVoiceStore } from "./voice-store";

export const LONGEST_MS = 5 * 60 * 1000;
export const NOTHING_HEARD = "Nichts gehört. Sprich etwas lauter oder prüfe dein Mikrofon.";
export const RECORDING_FULL = "Nach 5 Minuten endet die Aufnahme. Dein Text steht im Feld.";
const FAILED = "Die Sprache ließ sich nicht erkennen.";
const SPEECH_RATE = 16_000;

const sessions = new Map<string, VoiceSession>();

const activeChat = () => draftKey(useStudioStore.getState());

const isCurrent = (session: VoiceSession) => sessions.get(session.draft) === session;

export function voiceIn(chat = activeChat()): VoiceState {
  return useVoiceStore.getState()[chat] ?? SILENT_VOICE;
}

function show(chat: string, patch: Partial<VoiceState>) {
  useVoiceStore.setState({ [chat]: { ...voiceIn(chat), ...patch } });
}

function release(session: VoiceSession) {
  clearTimeout(session.limit);
  closeMicrophone(session.stream);
  session.stream = null;
  session.recorder = null;
}

function end(chat: string, patch: Partial<VoiceState> = {}) {
  sessions.delete(chat);
  show(chat, { ...SILENT_VOICE, ...patch });
}

function fail(session: VoiceSession, message: string, retry: VoiceRetry) {
  release(session);
  if (!isCurrent(session)) return;
  end(session.draft, { problem: { message, retry } });
  if (retry === "recognise") sessions.set(session.draft, session);
}

function deliver({ draft: key, goal, full }: VoiceSession, spoken: string) {
  const active = activeChat() === key;
  useStudioStore.setState((state) => {
    const draft = (active ? state.draft : state.drafts[key]) ?? EMPTY_DRAFT;
    return withDraft(state, key, { ...draft, text: withSpokenText(draft.text, spoken) });
  });
  end(key, { sendWanted: active && goal === "send" });
  if (full) toast.info(RECORDING_FULL);
}

async function recognise(session: VoiceSession, wav: Uint8Array) {
  session.wav = wav;
  show(session.draft, { phase: "recognising", stream: null, problem: null });
  try {
    const spoken = await dictate(session.id, wav);
    if (!isCurrent(session)) return;
    if (spoken) deliver(session, spoken);
    else fail(session, NOTHING_HEARD, "speak");
  } catch (cause) {
    if (!isCurrent(session)) return;
    if (lacksSpeechModel(cause)) show(session.draft, { phase: "model" });
    else fail(session, errorMessage(cause, FAILED), "recognise");
  }
}

async function finishRecording(session: VoiceSession, parts: Blob[]) {
  release(session);
  if (!isCurrent(session)) return;
  show(session.draft, { phase: "recognising", stream: null });
  try {
    if (!parts.some((part) => part.size)) { fail(session, NOTHING_HEARD, "speak"); return; }
    const samples = await decodeRecording(parts, SPEECH_RATE);
    if (!isCurrent(session)) return;
    if (isSilent(samples, SPEECH_RATE)) fail(session, NOTHING_HEARD, "speak");
    else await recognise(session, encodeWav(samples, SPEECH_RATE));
  } catch (cause) { fail(session, recordingError(cause), "speak"); }
}

export async function startVoice() {
  const draft = activeChat();
  if (voiceIn(draft).phase !== "idle") return;
  const session: VoiceSession = { id: crypto.randomUUID(), draft, goal: "text", full: false, stream: null, recorder: null, limit: undefined, wav: null };
  sessions.set(draft, session);
  show(draft, { ...SILENT_VOICE, phase: "asking" });
  try {
    session.stream = await openMicrophone();
    if (!isCurrent(session)) { release(session); return; }
    const parts: Blob[] = [];
    const recorder = new MediaRecorder(session.stream);
    session.recorder = recorder;
    recorder.ondataavailable = ({ data }) => { parts.push(data); };
    recorder.onstop = () => { void finishRecording(session, parts); };
    recorder.start();
    prepareDictation();
    session.limit = setTimeout(() => { session.full = true; finish(session, "text"); }, LONGEST_MS);
    show(draft, { phase: "listening", stream: session.stream, startedAt: Date.now() });
  } catch (cause) { fail(session, recordingError(cause), "speak"); }
}

function finish(session: VoiceSession | undefined, goal: VoiceGoal) {
  if (!session?.recorder || session.recorder.state === "inactive") return;
  session.goal = goal;
  show(session.draft, { phase: "recognising", stream: null });
  session.recorder.stop();
}

export function finishVoice(goal: VoiceGoal) {
  finish(sessions.get(activeChat()), goal);
}

export function cancelVoice(chat = activeChat()) {
  const session = sessions.get(chat);
  const { phase } = voiceIn(chat);
  end(chat);
  if (!session) return;
  if (session.recorder && session.recorder.state !== "inactive") session.recorder.stop();
  release(session);
  if (phase === "recognising") stopDictation(session.id);
}

export function recogniseAgain(chat = activeChat()) {
  const session = sessions.get(chat);
  if (!session?.wav) return;
  session.id = crypto.randomUUID();
  void recognise(session, session.wav);
}

export function leaveVoice(chat: string) {
  const session = sessions.get(chat);
  const { phase } = voiceIn(chat);
  if (phase === "asking") cancelVoice(chat);
  else if (phase === "listening") finish(session, "text");
  else if (session) session.goal = "text";
}
