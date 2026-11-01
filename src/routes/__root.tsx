import { RoutePending } from "@/components/routing/RoutePending";
import { RouteNotFound } from "@/components/routing/RouteNotFound";
import { Button } from "@/components/ui/button";
import {
  createRootRouteWithContext,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import App from "@/App";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: App,
  pendingComponent: RoutePending,
  notFoundComponent: RouteNotFound,
  errorComponent: RouteError,
});

function RouteError({ reset }: ErrorComponentProps) {
  const router = useRouter();

  return (
    <section className="container" role="alert">
      <h1>Something went wrong</h1>
      <Button variant="ghost"
        onClick={() => {
          void router.invalidate().then(reset);
        }}
      >
        Try again
      </Button>
    </section>
  );
}
