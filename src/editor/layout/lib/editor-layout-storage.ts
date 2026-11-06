import { persistBrowserSettings } from "@/convex/sync/lib/browser-settings";
import type { LayoutStorage } from "react-resizable-panels";
import { toast } from "sonner";

const TOTAL_PERCENT = 100;
const PERCENT_TOLERANCE = 0.01;
const temporaryLayouts = new Map<string, string>();

function isLayout(value: unknown) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const sizes = Object.values(value);
  return sizes.length > 0 && sizes.every((size): size is number => typeof size === "number" && Number.isFinite(size) && size >= 0 && size <= TOTAL_PERCENT)
    && Math.abs(sizes.reduce((total, size) => total + size, 0) - TOTAL_PERCENT) < PERCENT_TOLERANCE;
}

function readLayout(key: string) {
  if (temporaryLayouts.has(key)) return temporaryLayouts.get(key) ?? null;
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return null;
    return isLayout(JSON.parse(raw)) ? raw : null;
  } catch {
    return null;
  }
}

export const editorLayoutStorage: LayoutStorage = {
  getItem: readLayout,
  setItem: (key, value) => {
    try { localStorage.setItem(key, value); temporaryLayouts.delete(key); persistBrowserSettings(); }
    catch {
      temporaryLayouts.set(key, value);
      toast.error("Layout konnte nicht gespeichert werden.", { id: "editor-layout-storage" });
    }
  },
};
