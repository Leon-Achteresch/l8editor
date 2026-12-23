import { DeferredToaster } from "./DeferredToaster";
import { HotkeysProvider } from "@tanstack/react-hotkeys";
import { PacerProvider } from "@tanstack/react-pacer";
import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import type { PropsWithChildren } from "react";
import { SharedTooltipProvider } from "@/components/interaction/SharedTooltipProvider";
import { useWebviewInteractions } from "@/hooks/use-webview-interactions";
import { defaultDebounceOptions } from "@/lib/pacer";

export function AppProviders({
  children,
  queryClient,
}: PropsWithChildren<{ queryClient: QueryClient }>) {
  useWebviewInteractions();

  return (
    <QueryClientProvider client={queryClient}>
      <PacerProvider defaultOptions={{ debouncer: defaultDebounceOptions }}>
        <HotkeysProvider defaultOptions={{ hotkey: { preventDefault: true } }}>
          <SharedTooltipProvider>{children}<DeferredToaster /></SharedTooltipProvider>
        </HotkeysProvider>
      </PacerProvider>
    </QueryClientProvider>
  );
}
