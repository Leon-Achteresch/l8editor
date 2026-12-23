import { foldSearchName } from "../../lib/fold-search-name";
import type { Addon } from "../types/addon-catalog";

export function searchAddons(addons: Addon[], search: string, category: string) {
  const words = foldSearchName(search).split(/\s+/).filter(Boolean);
  return addons.filter((addon) => {
    const text = foldSearchName([addon.name, addon.category, addon.description, ...addon.keywords].join(" "));
    return (!category || addon.category === category) && words.every((word) => text.includes(word));
  });
}
