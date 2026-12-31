import { lazy } from "react";

export const LazyGuideOverlay = lazy(() => import("./GuideOverlay").then(({ GuideOverlay }) => ({ default: GuideOverlay })));
