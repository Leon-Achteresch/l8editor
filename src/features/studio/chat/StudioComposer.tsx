import { open } from "@tauri-apps/plugin-dialog";
import type { FormEvent } from "react";
import { AiChatNotice } from "@/features/ai-chat/AiChatNotice";
import { ReferenceCard } from "@/features/ai-chat/reference/ReferenceCard";
import { errorMessage } from "@/lib/error-message";
import { toast } from "@/lib/toast";
import { activeThread } from "../lib/studio-active";
import { isEmptyDraft } from "../lib/studio-drafts";
import { LOCAL_TALK } from "../lib/studio-runner";
import { useStudioStore } from "../lib/studio-store";
import { useDraftReference } from "./hooks/use-draft-reference";
import { StudioComposerChips } from "./StudioComposerChips";
import { StudioComposerInput } from "./StudioComposerInput";
import { StudioComposerTools } from "./StudioComposerTools";
import type { StudioComposerProps } from "./types/studio-composer";

export function StudioComposer({ provider, input, onManageStyles }: StudioComposerProps) {
  const reference = useDraftReference();
  const empty = useStudioStore((state) => isEmptyDraft(state.draft));
  const staysLocal = useStudioStore((state) => activeThread(state)?.transcript.local === true && state.target !== null && !state.target.local);
  const loaded = useStudioStore((state) => state.activeThreadId === null || state.threads[state.activeThreadId] !== undefined);
  const targeted = useStudioStore((state) => state.target !== null);
  const send = useStudioStore((state) => state.send);
  const change = useStudioStore((state) => state.changeDraft);
  const startOver = useStudioStore((state) => state.continueInNewThread);
  const sendable = !empty && targeted && loaded && !staysLocal && !reference.busy;
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (sendable) send();
  };
  const chooseFiles = async () => {
    try {
      const paths = await open({ title: "Dateien anhängen", multiple: true, directory: false });
      const { files } = useStudioStore.getState().draft;
      if (paths?.length) change({ files: [...new Set([...files, ...paths])] });
    } catch (cause) { toast.error(errorMessage(cause, "Die Dateiauswahl ließ sich nicht öffnen.")); }
    input.current?.focus();
  };
  return <form className="studio-composer" aria-label="Nachricht schreiben" onSubmit={submit}>
    {staysLocal && <AiChatNotice message={LOCAL_TALK} action="Neuer Chat" onAction={startOver} />}
    <ReferenceCard reference={reference} cost={false} />
    <StudioComposerChips hideReference={reference.video !== null} />
    <StudioComposerInput input={input} onSend={submit} onManageStyles={onManageStyles} />
    <StudioComposerTools provider={provider} reference={reference} sendable={sendable} onFiles={() => void chooseFiles()} onManageStyles={onManageStyles} />
  </form>;
}
