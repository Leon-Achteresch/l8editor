import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AddonSourceProps } from "./types/addons";
import "./addons.css";

export function AddonSource({ addon, busy, onEdit }: AddonSourceProps) {
  return <div className="addon-source">
    <span>Add-on<strong>{addon.name ?? addon.id}</strong></span>
    <Button size="sm" variant="secondary" disabled={busy} onClick={onEdit}><SlidersHorizontal size={13} aria-hidden="true" />Anpassen</Button>
  </div>;
}
