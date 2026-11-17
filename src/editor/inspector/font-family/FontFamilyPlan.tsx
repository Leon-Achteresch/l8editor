import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { readFontFamilyPlan } from "./lib/font-family";
import { FontFamilyMapping } from "./FontFamilyMapping";
import type { TextFontFamilyProps } from "./types/font-family";

export function FontFamilyPlan({ property, context, dirty }: TextFontFamilyProps) {
  const scope = useId();
  const target = { comp: context.comp, layer: context.layer, prop: property.uid };
  const available = !context.busy && !dirty;
  const inspection = useQuery({ queryKey: ["text-font-family", scope, target, context.revision, property], queryFn: () => readFontFamilyPlan(target),
    enabled: available, retry: false, gcTime: 0, refetchOnWindowFocus: false, placeholderData: undefined });
  if (dirty) return <p className="muted">Texteingabe zuerst übernehmen oder verwerfen.</p>;
  if (context.busy) return <p role="status">Textebene wird aktualisiert …</p>;
  if (inspection.isFetching) return <p role="status">Schriftinventar und Textstände werden geprüft …</p>;
  if (inspection.error) return <p role="alert">{inspection.error.message}</p>;
  return inspection.data ? <FontFamilyMapping key={inspection.data.revision} plan={inspection.data} context={context} /> : null;
}
