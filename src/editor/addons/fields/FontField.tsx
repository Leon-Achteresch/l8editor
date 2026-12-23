import { useQuery } from "@tanstack/react-query";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { fontsQueryOptions } from "../lib/fonts";
import type { AddonFieldProps } from "../types/addons";

export function FontField({ field, value, disabled, onChange }: AddonFieldProps) {
  const fonts = useQuery(fontsQueryOptions);
  const chosen = typeof value === "string" ? value : "";
  const families = (fonts.data ?? []).map((font) => font.family);
  const options = (families.includes(chosen) ? families : [chosen, ...families]).map((family) => ({ value: family, label: family }));
  return <label className="studio-field">{field.label}<StudioSelect aria-label={field.label} value={chosen} disabled={disabled} options={{ currentLabel: chosen, load: () => options }} onValueChange={onChange} /></label>;
}
