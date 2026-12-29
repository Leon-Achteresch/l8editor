import { lazy } from "react";

export const LazyFeedbackPanel = lazy(() => import("./FeedbackPanel").then(({ FeedbackPanel }) => ({ default: FeedbackPanel })));
