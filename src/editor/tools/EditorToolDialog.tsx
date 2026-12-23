import type { ComponentType } from "react";
import { AttributesDialog } from "../clips/AttributesDialog";
import { SpeedRampDialog } from "../clips/SpeedRampDialog";
import { CompareDialog } from "../color/CompareDialog";
import { ReframeDialog } from "../composition/reframe/ReframeDialog";
import { CaptionStyleDialog } from "../composition/subtitles/CaptionStyleDialog";
import { KeyframeCurveDialog } from "../keyframes/curve/KeyframeCurveDialog";
import { MarkersDialog } from "../markers/MarkersDialog";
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
  "clip.speedRamp": SpeedRampDialog,
  "clip.pasteAttributes": AttributesDialog,
  "comp.reframe": ReframeDialog,
  "color.compare": CompareDialog,
  "markers.list": MarkersDialog,
  "text.captionStyle": CaptionStyleDialog,
  "keys.interpolation": KeyframeCurveDialog,
  "keys.velocity": KeyframeCurveDialog,
};

export function EditorToolDialog({ tool, comp, project, ...props }: EditorToolDialogProps) {
  const Tool = tool ? TOOLS[tool.command] : undefined;
  if (!tool || !Tool || !comp || !project) return null;
  return <Tool key={`${tool.command}:${tool.run}`} comp={comp} project={project} {...props} />;
}
