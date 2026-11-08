import { useRouter } from '@tanstack/react-router';
import type { ErrorComponentProps } from '@tanstack/react-router';
import { ErrorFallback } from './error-fallback';

export function RouteError({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  return <ErrorFallback key={String(error)} error={error} onRetry={async () => { await router.invalidate(); reset(); }} />;
}
