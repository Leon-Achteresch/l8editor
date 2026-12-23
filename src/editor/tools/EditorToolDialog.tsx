import type { ComponentType } from "react";
import { CompareDialog } from "../color/CompareDialog";
import { ReframeDialog } from "../composition/reframe/ReframeDialog";
import { CaptionStyleDialog } from "../composition/subtitles/CaptionStyleDialog";
import { BeatsDialog } from "../sound/BeatsDialog";
import { DuckingDialog } from "../sound/DuckingDialog";
import { LoudnessDialog } from "../sound/LoudnessDialog";
import { PausesDialog } from "../sound/PausesDialog";
import type { EditorToolDialogProps, EditorToolProps } from "./types/editor-tool";

const TOOLS: Record<string, ComponentType<EditorToolProps>> = {
  "audio.normalize": LoudnessDialog,
  "audio.duck": DuckingDialog,
  "clip.removeSilences": PausesDialog,
  "audio.markBeats": BeatsDialog,
  "comp.reframe": ReframeDialog,
  "color.compare": CompareDialog,
  "text.captionStyle": CaptionStyleDialog,
};

export function EditorToolDialog({ tool, comp, project, ...props }: EditorToolDialogProps) {
  const Tool = tool ? TOOLS[tool.command] : undefined;
  if (!tool || !Tool || !comp || !project) return null;
  return <Tool key={`${tool.command}:${tool.run}`} comp={comp} project={project} {...props} />;
}
