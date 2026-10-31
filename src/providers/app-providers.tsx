import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { PacerProvider } from "@tanstack/react-pacer";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { LazyMotion, MotionConfig } from "motion/react";
import type { PropsWithChildren } from "react";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useWebviewInteractions } from "@/hooks/use-webview-interactions";
import { defaultDebounceOptions } from "@/lib/pacer";

const loadMotionFeatures = () =>
  import("@/lib/motion-features").then((module) => module.default);

export function AppProviders({
  children,
  queryClient,
}: PropsWithChildren<{ queryClient: QueryClient }>) {
  useWebviewInteractions();

  return (
    <QueryClientProvider client={queryClient}>
      <PacerProvider defaultOptions={{ debouncer: defaultDebounceOptions }}>
        <HotkeysProvider defaultOptions={{ hotkey: { preventDefault: true } }}>
          <MotionConfig reducedMotion="user" transition={{ duration: 0.2 }}>
            <LazyMotion features={loadMotionFeatures}>
              <TooltipProvider>{children}</TooltipProvider>
            </LazyMotion>
          </MotionConfig>
        </HotkeysProvider>
      </PacerProvider>
    </QueryClientProvider>
  );
}
