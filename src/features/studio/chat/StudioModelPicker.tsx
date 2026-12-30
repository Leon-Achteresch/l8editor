import { ChevronDown, KeyRound, Settings2 } from "lucide-react";
import { useState } from "react";
import { IconButton } from "@/components/interaction/IconButton";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { AiModelSelect } from "@/features/ai-chat/AiModelSelect";
import { AiProfileSelect } from "@/features/ai-chat/AiProfileSelect";
import { toast } from "@/lib/toast";
import { useStudioStore } from "../lib/studio-store";
import type { StudioEffort } from "../types/studio-turn";
import { modelName } from "./lib/model-name";
import type { StudioModelPickerProps } from "./types/studio-composer";

const EFFORTS: readonly { value: StudioEffort | ""; label: string }[] = [{ value: "", label: "Standard" }, { value: "low", label: "Niedrig" }, { value: "medium", label: "Mittel" }, { value: "high", label: "Hoch" }];
const DEFAULT_MODEL = "default";

function focusPanel(event: Event) {
  event.preventDefault();
  if (event.currentTarget instanceof HTMLElement) event.currentTarget.focus();
}

export function StudioModelPicker({ provider }: StudioModelPickerProps) {
  const { ai, models, ready, anthropic, keyReady, key, custom, endpointSaved, editing } = provider;
  const effort = useStudioStore((state) => state.settings.effort);
  const change = useStudioStore((state) => state.changeSettings);
  const name = ai.current?.label.replace(/ \(.*\)$/, "") ?? "KI wählen";
  const model = models.model && models.model !== DEFAULT_MODEL ? modelName(models.model, models.models) : null;
  const [open, setOpen] = useState(false);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button variant="ghost" size="sm" className="studio-model" aria-label={`KI-Modell: ${[name, model].filter(Boolean).join(", ")}`}><span>{model ?? name}</span><ChevronDown aria-hidden="true" /></Button></PopoverTrigger>
    <PopoverContent className="studio-model-panel" align="start" side="top" onOpenAutoFocus={focusPanel}>
      <div className="studio-model-field"><span>Anbieter</span><div><AiProfileSelect profiles={ai.profiles} value={ai.profile} disabled={false} onChange={ai.choose} />
        {anthropic && keyReady && <IconButton icon={<KeyRound size={14} />} title="API-Key entfernen" tooltip="Aus dem Schlüsselbund entfernen" size="icon-sm" onClick={() => void key.clear().then((failure) => { if (failure) toast.error(failure); })} />}
      </div></div>
      {custom && endpointSaved && !editing && <Button variant="outline" size="sm" className="studio-model-address" onClick={() => { setOpen(false); provider.setEditing(true); }}><Settings2 aria-hidden="true" />Adresse ändern</Button>}
      {ready && (models.loading || models.model !== null) && <div className="studio-model-field"><span>Modell</span><div><AiModelSelect models={models.models} value={models.model} loading={models.loading} disabled={false} nameOf={(id) => modelName(id, models.models)} onChange={models.choose} /></div></div>}
      <div className="studio-model-field"><span>Denkaufwand</span><div><StudioSelect aria-label="Denkaufwand" options={EFFORTS} value={effort ?? ""} onValueChange={(value) => change({ effort: EFFORTS.find((option) => option.value === value)?.value || null })} /></div></div>
    </PopoverContent>
  </Popover>;
}
