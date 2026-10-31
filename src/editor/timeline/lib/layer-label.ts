const LABEL_COLORS: Record<string, string> = {
  None: "#505050", Red: "#b53838", Yellow: "#e4d84c", Aqua: "#a9cbc7",
  Pink: "#e5bcc9", Lavender: "#a9a9ca", Peach: "#e7c19e", SeaFoam: "#b3c7b3",
  Blue: "#677de0", Green: "#4aa44c", Purple: "#8e2c9a", Orange: "#e8920d",
  Brown: "#7f452a", Fuchsia: "#f46dd6", Cyan: "#3da2a5", Sandstone: "#a89677", DarkGreen: "#1e401e",
};

export function layerLabelColor(label: string | undefined, type: string): string {
  if (label && LABEL_COLORS[label]) return LABEL_COLORS[label];
  if (type === "Composition") return LABEL_COLORS.Sandstone;
  if (type === "Shape") return LABEL_COLORS.Blue;
  if (type === "Audio") return LABEL_COLORS.SeaFoam;
  return LABEL_COLORS.Red;
}
