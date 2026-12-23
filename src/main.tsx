import "@/lib/zod-jitless";
import { AppErrorBoundary } from "@/features/errors/app-error-boundary";
import { MotionProvider } from "./providers/motion-provider";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";
import { LazyEditor } from "@/editor/shell/LazyEditor";
import "./App.css";
import { DesktopProvider } from "@/features/desktop/desktop-provider";
import { installErrorLog } from "@/features/errors/lib/error-log";
import { cleanLoggedErrors } from "@/features/feedback/lib/clean-logged-errors";
import { NativeShellProvider } from "@/features/desktop/native-shell-provider";
installErrorLog(cleanLoggedErrors);
void LazyEditor.preload?.();
const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MotionProvider>
      <NativeShellProvider>
        <AppErrorBoundary>
          <AppProviders queryClient={queryClient}>
            <AppErrorBoundary>
              <DesktopProvider><RouterProvider router={router} /></DesktopProvider>
            </AppErrorBoundary>
          </AppProviders>
        </AppErrorBoundary>
      </NativeShellProvider>
    </MotionProvider>
  </React.StrictMode>,
);
