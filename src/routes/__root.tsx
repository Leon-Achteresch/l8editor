import { Button } from "@/components/ui/button";
import {
  createRootRouteWithContext,
  Link,
  useRouter,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import type { QueryClient } from "@tanstack/react-query";
import App from "@/App";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: App,
  pendingComponent: () => <p role="status">Loading…</p>,
  notFoundComponent: () => (
    <section className="container">
      <h1>Page not found</h1>
      <Link to="/">Back to home</Link>
    </section>
  ),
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
