import { Button } from "@/components/ui/button";
import { addonStrip } from "./lib/addon-strips";
import type { AddonCardProps } from "./types/addons";

export function AddonCard({ addon, onOpen }: AddonCardProps) {
  const strip = addonStrip(addon.id);
  return <li>
    <Button variant="ghost" className="addon-card" aria-description={addon.description} title={addon.description} onClick={() => onOpen({ id: addon.id })}>
      <span className="addon-card-picture" aria-hidden="true">{strip && <img src={strip} alt="" loading="lazy" decoding="async" draggable={false} />}</span>
      <span className="addon-card-name">{addon.name}</span>
    </Button>
  </li>;
}
