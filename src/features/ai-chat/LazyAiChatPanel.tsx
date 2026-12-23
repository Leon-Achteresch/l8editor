import { lazy } from "react";

export const LazyAiChatPanel = lazy(() => import("./AiChatPanel").then(({ AiChatPanel }) => ({ default: AiChatPanel })));
