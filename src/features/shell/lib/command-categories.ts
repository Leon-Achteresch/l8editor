import { AudioLines, CircleHelp, File, Layers2, PanelsTopLeft, Scan, Scissors, Spline, Undo2, WandSparkles, PanelLeft } from "lucide-react";

export const COMMAND_CATEGORIES = [
  { label: "Datei", icon: File },
  { label: "Bearbeiten", icon: Undo2 },
  { label: "Komposition", icon: PanelsTopLeft },
  { label: "Ebene", icon: Layers2 },
  { label: "Clip", icon: Scissors },
  { label: "Ton", icon: AudioLines },
  { label: "Effekt", icon: WandSparkles },
  { label: "Animation", icon: Spline },
  { label: "Ansicht", icon: Scan },
  { label: "Fenster", icon: PanelLeft },
  { label: "Hilfe", icon: CircleHelp },
];
