import { useState } from "react";
import type { AddonTarget } from "../types/addon-catalog";

export function useAddonDialog(beforeOpen: () => void) {
  const [target, setTarget] = useState<AddonTarget | null>(null);
  const [browsing, setBrowsing] = useState(false);
  const open = (next: AddonTarget) => { beforeOpen(); setBrowsing(false); setTarget(next); };
  return { target, open, close: () => setTarget(null), browsing, setBrowsing, browse: () => setBrowsing(true) };
}
