import { useSyncExternalStore } from "react";
import { propertyTexts, subscribePropertyTexts } from "../lib/property-texts";

export function usePropertyTextsReady() {
  return useSyncExternalStore(subscribePropertyTexts, () => propertyTexts() !== null);
}
