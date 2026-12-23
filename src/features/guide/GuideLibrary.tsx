import { ArrowRight, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EDITOR_COMMAND_LABELS } from "@/editor/lib/editor-command-labels";
import { FIRST_STEPS_COMMAND, openFirstSteps } from "./lib/first-steps";
import { useGuideStore } from "./lib/guide-store";
import { GUIDE_TOPICS } from "./lib/guide-topics";
import type { GuideTopic } from "./types/guide";
import "./guide-library.css";

export function GuideLibrary() {
  const start = useGuideStore((state) => state.start);
  const open = (topic: GuideTopic) => {
    window.location.hash = "/";
    start(topic.build, topic.id);
  };
  return <section className="guide-library" aria-labelledby="guide-library-title">
    <h3 id="guide-library-title">Zeig mir, wie es geht</h3>
    <Button variant="secondary" size="sm" onClick={openFirstSteps}><Sprout aria-hidden="true" />{EDITOR_COMMAND_LABELS[FIRST_STEPS_COMMAND]}<ArrowRight aria-hidden="true" /></Button>
    <ul>
      {GUIDE_TOPICS.map((topic) => <li key={topic.id}>
        <Button variant="outline" size="sm" onClick={() => open(topic)}>{topic.title}</Button>
      </li>)}
    </ul>
  </section>;
}
