import { createFileRoute } from "@tanstack/react-router";
import { LazyEditor } from "@/editor/shell/LazyEditor";
import { LazyStudioPanels } from "@/features/studio/shell/LazyStudioPanels";

export const Route = createFileRoute("/studio")({
  loader: () => Promise.all([LazyEditor.preload(), LazyStudioPanels.preload()]),
  component: () => null,
});
