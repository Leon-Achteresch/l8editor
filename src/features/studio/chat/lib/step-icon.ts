import { AudioLines, BookOpen, BookOpenText, Bot, Box, Camera, Captions, Diamond, Eye, FileVideo, Images, Move3d, Palette, Save, Scissors, Shapes, ShieldCheck, SlidersHorizontal, Sparkles, SquareTerminal, Type, Undo2 } from "lucide-react";
import type { LucideIcon } from "lucide-react";

const ICONS: ReadonlyMap<string, LucideIcon> = new Map([
  ["look", Images], ["transcript", AudioLines], ["rough_cut", Scissors], ["captions", Captions], ["add_graphic", Shapes],
  ["check_video", ShieldCheck], ["export_video", FileVideo], ["code_scene", Box], ["space", Move3d], ["render_preview", Eye],
  ["compare_style", Eye], ["render_frame", Camera], ["add_keyframe", Diamond], ["add_effect", Sparkles], ["save_style", Palette],
  ["save_project", Save], ["run_script", SquareTerminal], ["undo", Undo2], ["delegate", Bot], ["skill", BookOpenText], ["font", Type],
]);
const READS = /^(?:get|list|describe|explain|command_list)/;

export function stepIcon(tool: string): LucideIcon {
  return ICONS.get(tool) ?? (READS.test(tool) ? BookOpen : SlidersHorizontal);
}
