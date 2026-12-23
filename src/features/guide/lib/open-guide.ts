import type { GuideTopic } from "../types/guide";
import { useGuideStore } from "./guide-store";

export function openGuide(topic: GuideTopic) {
  window.location.hash = "/";
  useGuideStore.getState().start(topic.build, topic.id);
}
