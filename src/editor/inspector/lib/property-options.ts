import type { StudioSelectOption } from "@/components/interaction/types/studio-select";
import type { PropertyValue } from "../types/properties";

export function propertySelectOptions(options: NonNullable<PropertyValue["options"]>, draft: string): StudioSelectOption[] {
  if (options.some(option=>String(option.value)===draft)) return options;
  return [...options,{value:draft,label:`Unbekannt (${draft})`,disabled:true}];
}
