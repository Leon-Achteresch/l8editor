import { lazyRouteComponent } from "@tanstack/react-router";

export const LazyEditor = lazyRouteComponent(() => import("../Editor"), "Editor");
