import type { z } from "zod";
import type { ExecuteCommand } from "../../../inspector/types/properties";
import type { fadeStateSchema } from "../lib/audio-fades";

export type AudioFadeState = z.infer<typeof fadeStateSchema>;
export type AudioFadeTarget = AudioFadeState["target"];

export interface AudioFadeContext {
  comp: number;
  execute: ExecuteCommand;
}

export interface AudioFadeButtonProps {
  target: AudioFadeTarget;
  name: string;
  execute: ExecuteCommand;
  disabled: boolean;
  configured: boolean;
}

export interface AudioFadeDialogBodyProps {
  target: AudioFadeTarget;
  execute: ExecuteCommand;
  disabled: boolean;
  onApplying: (applying: boolean) => void;
  close: () => void;
}

export interface AudioFadeFormProps extends Omit<AudioFadeDialogBodyProps, "target"> {
  state: AudioFadeState;
  reload: () => void;
}
