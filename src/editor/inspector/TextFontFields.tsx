import { useQuery } from "@tanstack/react-query";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { fontsQueryOptions } from "../addons/lib/fonts";
import { matchingStyle, withCurrent } from "./lib/text-document";
import type { TextFontFieldsProps } from "./types/text-style-fields";

export function TextFontFields({ name, font, style, busy, onChange }: TextFontFieldsProps) {
  const { data: fonts = [] } = useQuery(fontsQueryOptions);
  const stylesOf = (family: string) => fonts.find((item) => item.family === family)?.styles ?? [];
  const options = (values: string[], current: string) => ({ currentLabel: current, load: () => withCurrent(values, current).map((value) => ({ value, label: value })) });
  return <>
    <label>Schrift<StudioSelect aria-label={`${name} Schrift`} disabled={busy} value={font} options={options(fonts.map((item) => item.family), font)}
      onValueChange={(next) => onChange({ font: next, style: matchingStyle(stylesOf(next), style) })} /></label>
    <label>Schnitt<StudioSelect aria-label={`${name} Schriftschnitt`} disabled={busy} value={style} options={options(stylesOf(font), style)} onValueChange={(next) => onChange({ style: next })} /></label>
  </>;
}
