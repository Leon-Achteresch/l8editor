import { RoutePending } from "@/components/routing/RoutePending";
import { RouteNotFound } from "@/components/routing/RouteNotFound";
import { RouteError } from "@/features/errors/route-error";
import { createRootRouteWithContext } from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import App from "@/App";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: App,
  pendingComponent: RoutePending,
  notFoundComponent: RouteNotFound,
  errorComponent: RouteError,
});
