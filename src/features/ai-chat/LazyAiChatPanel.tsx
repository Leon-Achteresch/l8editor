import { lazyRouteComponent } from "@tanstack/react-router";

export const LazyAiChatPanel = lazyRouteComponent(() => import("./AiChatPanel"), "AiChatPanel");
