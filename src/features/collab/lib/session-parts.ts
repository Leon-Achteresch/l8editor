import { lazy } from "react";

export const CollabPeople = lazy(() => import("../CollabPeople").then((part) => ({ default: part.CollabPeople })));
export const PeerTimeline = lazy(() => import("../PeerTimeline").then((part) => ({ default: part.PeerTimeline })));
export const PeerViewer = lazy(() => import("../PeerViewer").then((part) => ({ default: part.PeerViewer })));
