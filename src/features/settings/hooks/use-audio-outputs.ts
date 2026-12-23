import { useQuery, useQueryClient } from "@tanstack/react-query";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { canChooseAudioOutput, connectedAudioOutputs, watchAudioOutputs } from "@/editor/playback/lib/audio-output";

const AUDIO_OUTPUTS_KEY = ["audio-outputs"] as const;

async function loadAudioOutputs() {
  if (isTauri()) await invoke("allow_sound_outputs");
  return connectedAudioOutputs();
}

export function useAudioOutputs() {
  const client = useQueryClient();
  const { data } = useQuery({ queryKey: AUDIO_OUTPUTS_KEY, queryFn: loadAudioOutputs, enabled: canChooseAudioOutput(), retry: false, staleTime: 0 });
  useEffect(() => watchAudioOutputs(() => void client.invalidateQueries({ queryKey: AUDIO_OUTPUTS_KEY })), [client]);
  return data;
}
