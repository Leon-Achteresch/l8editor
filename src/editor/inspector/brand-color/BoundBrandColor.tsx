import { useQuery } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { BrandSwatch } from "./BrandSwatch";
import { readBoundBrandValue } from "./lib/brand-color";
import type { PropertyFieldProps } from "../types/properties";

export function BoundBrandColor({ property, context }: PropertyFieldProps) {
  const target = { comp: context.comp, layer: context.layer, prop: property.uid };
  const expression = property.expression ?? "";
  const value = useQuery({
    queryKey: ["bound-brand-color", context.projectGeneration, context.revision, target, context.time, expression],
    queryFn: () => readBoundBrandValue(target, expression, context.time),
    enabled: !context.busy || context.locked === true, staleTime: Infinity, gcTime: 0, retry: false,
  });
  if (value.error) return <p role="status" title={errorMessage(value.error, "Farbverknüpfung unterbrochen.")} className="text-xs text-destructive">
    Gebundener Wert nicht verfügbar
  </p>;
  if (value.data) return <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">Gebundener Wert <BrandSwatch color={value.data} /></p>;
  return null;
}
