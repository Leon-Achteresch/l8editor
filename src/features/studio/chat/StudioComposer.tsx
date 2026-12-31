import { open } from "@tauri-apps/plugin-dialog";
import type { FormEvent } from "react";
import { ReferenceCard } from "@/features/ai-chat/reference/ReferenceCard";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { activeThread } from "../lib/studio-active";
import { isEmptyDraft } from "../lib/studio-drafts";
import { asksBeforeSharing, sharingQuestion } from "../lib/studio-local-talk";
import { draftKey } from "../lib/studio-state";
import { useStudioStore } from "../lib/studio-store";
import { useStudioChat } from "./hooks/use-studio-chat";
import { useVoiceComposer } from "../voice/hooks/use-voice-composer";
import { cancelVoice } from "../voice/lib/voice-session";
import { VoiceBar } from "../voice/VoiceBar";
import { VoiceProblemNotice } from "../voice/VoiceProblemNotice";
import { useDraftReference } from "./hooks/use-draft-reference";
import { StudioComposerChips } from "./StudioComposerChips";
import { StudioComposerInput } from "./StudioComposerInput";
import { StudioComposerTools } from "./StudioComposerTools";
import { StudioNotice } from "./StudioNotice";
import type { StudioComposerProps } from "./types/studio-composer";

export function StudioComposer({ provider, input, onManageStyles }: StudioComposerProps) {
  const reference = useDraftReference();
  const empty = useStudioChat((state) => isEmptyDraft(state.draft));
  const question = useStudioChat((state) => {
    const thread = activeThread(state);
    return thread && state.target && asksBeforeSharing(state, thread) ? sharingQuestion(thread, state.target) : null;
  });
  const share = useStudioChat((state) => state.shareTalk);
  const loaded = useStudioChat((state) => state.activeThreadId === null || state.threads[state.activeThreadId] !== undefined);
  const targeted = useStudioChat((state) => state.target !== null);
  const send = useStudioChat((state) => state.send);
  const change = useStudioChat((state) => state.changeDraft);
  const startOver = useStudioChat((state) => state.continueInNewThread);
  const sendable = !empty && targeted && loaded && question === null && !reference.busy;
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const chat = draftKey(useStudioStore.getState());
    if (sendable && send()) cancelVoice(chat);
  };
  const speakingIn = useVoiceComposer({ input, onSend: submit });
  const chooseFiles = async () => {
    const chat = draftKey(useStudioStore.getState());
    try {
      const paths = await open({ title: "Dateien anhängen", multiple: true, directory: false });
      if (paths?.length) change(({ files }) => ({ files: [...new Set([...files, ...paths])] }), chat);
    } catch (cause) { toast.error(errorMessage(cause, "Die Dateiauswahl ließ sich nicht öffnen.")); }
    input.current?.focus();
  };
  return <form className="studio-composer" aria-label="Nachricht schreiben" onSubmit={submit}>
    {question !== null && <StudioNotice message={question} action="Ja, hier weiter" onAction={share} other="Neuer Chat" onOther={startOver} />}
    <VoiceProblemNotice />
    <ReferenceCard reference={reference} cost={false} />
    <StudioComposerChips hideReference={reference.video !== null} />
    {speakingIn !== null ? <VoiceBar key={speakingIn} chat={speakingIn} /> : <>
      <StudioComposerInput input={input} onSend={submit} onManageStyles={onManageStyles} />
      <StudioComposerTools provider={provider} reference={reference} sendable={sendable} onFiles={() => void chooseFiles()} onManageStyles={onManageStyles} />
    </>}
  </form>;
}
