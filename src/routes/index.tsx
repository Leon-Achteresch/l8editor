import { createFileRoute } from "@tanstack/react-router";
import { LazyEditor } from "@/editor/shell/LazyEditor";

export const Route = createFileRoute("/")({
  loader: () => LazyEditor.preload?.(),
  // The host keeps the editor mounted when the user visits settings.
  component: () => null,
});
