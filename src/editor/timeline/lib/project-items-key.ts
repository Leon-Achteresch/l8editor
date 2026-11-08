import type { Snapshot } from "../../types/editor";

export function projectItemsKey(items: Snapshot["project"]["items"] | undefined) {
  return JSON.stringify(items?.map((item) => [item.id, item.name, item.type]) ?? []);
}
