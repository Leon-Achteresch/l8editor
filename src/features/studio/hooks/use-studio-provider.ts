import { useLayoutEffect, useState } from "react";
import { useAiModels } from "@/features/ai-chat/hooks/use-ai-models";
import { useAiProfile } from "@/features/ai-chat/hooks/use-ai-profile";
import { useAnthropicKey } from "@/features/ai-chat/hooks/use-anthropic-key";
import { useCliStatus } from "@/features/ai-chat/hooks/use-cli-status";
import { useCustomEndpoint } from "@/features/ai-chat/hooks/use-custom-endpoint";
import { useToolSupport } from "@/features/ai-chat/hooks/use-tool-support";
import { isCliProfile } from "@/features/ai-chat/lib/ai-profiles";
import { useLicense } from "@/features/license/hooks/use-license";
import { hasPro } from "@/features/license/lib/license";
import { useDataNotice } from "@/features/privacy/hooks/use-data-notice";
import { dataRecipient, footageRecipient } from "@/features/privacy/lib/data-recipient";
import { sameTarget } from "../lib/studio-provider-check";
import { useStudioStore } from "../lib/studio-store";
import type { StudioAiTarget } from "../types/studio-ai-target";

export function useStudioProvider() {
  const license = useLicense();
  const locked = license.status ? !hasPro(license.status) : false;
  const key = useAnthropicKey();
  const ai = useAiProfile();
  const endpoint = useCustomEndpoint(ai.replaceProfiles);
  const cli = useCliStatus(ai.profile);
  const [editing, setEditing] = useState(false);
  const viaCli = isCliProfile(ai.profile);
  const anthropic = ai.profile === "anthropic";
  const custom = ai.profile === "custom";
  const keyReady = key.status?.set === true;
  const endpointSaved = custom && ai.current?.ready === true;
  const reachable = viaCli ? cli.ready : anthropic ? keyReady : custom ? endpointSaved && !editing : true;
  const ready = !license.isPending && !locked && ai.current !== null && reachable;
  const models = useAiModels(ai.current, ready);
  const notice = useDataNotice(ready && ai.current && models.model ? footageRecipient(dataRecipient(ai.current, models.model)) : null);
  const tools = useToolSupport(ready && !notice.pending ? ai.current : null, models.model);
  const checking = license.isPending || ai.loading || !ai.profile || (viaCli && cli.checking) || (anthropic && !key.status && !key.error) || models.loading;
  const usable = ready && !notice.pending && !tools.missing && !models.error;
  const { current } = ai;
  const { model } = models;
  const setTarget = useStudioStore((state) => state.setTarget);

  useLayoutEffect(() => {
    const recipient = current && model ? dataRecipient(current, model) : null;
    const shown: StudioAiTarget | null = current && model ? { profile: current.id, model, address: current.baseUrl, local: recipient === null, recipient: recipient && { key: recipient.key, name: recipient.name } } : null;
    if (!checking) setTarget(usable ? shown : null);
    else if (!sameTarget(useStudioStore.getState().target, shown)) setTarget(null);
  }, [checking, usable, current, model, setTarget]);

  const saveEndpoint = async (baseUrl: string, apiKey: string) => {
    const failure = await endpoint.save(baseUrl, apiKey);
    if (!failure) { setEditing(false); models.retry(); }
    return failure;
  };
  const removeEndpoint = async () => {
    const failure = await endpoint.remove();
    if (!failure) setEditing(false);
    return failure;
  };

  const changeLogin = () => {
    if (viaCli) cli.recheck();
    else if (custom) setEditing(true);
    else void key.clear();
  };

  return { changeLogin, locked, ai, cli, viaCli, anthropic, custom, key, keyReady, endpoint, endpointSaved, editing, setEditing, saveEndpoint, removeEndpoint, ready, models, notice, tools, checking, usable: usable && current !== null && model !== null };
}
