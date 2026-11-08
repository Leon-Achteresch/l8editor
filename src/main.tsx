import { AppErrorBoundary } from "@/features/errors/app-error-boundary";
import { MotionProvider } from "./providers/motion-provider";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";
import { AuthProvider } from "@/auth/auth-provider";
import "./App.css";
import { DesktopProvider } from "@/features/desktop/desktop-provider";
import { NativeShellProvider } from "@/features/desktop/native-shell-provider";

const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MotionProvider>
      <NativeShellProvider>
        <AppErrorBoundary>
          <AuthProvider>
            <AppProviders queryClient={queryClient}>
              <DesktopProvider><RouterProvider router={router} /></DesktopProvider>
            </AppProviders>
          </AuthProvider>
        </AppErrorBoundary>
      </NativeShellProvider>
    </MotionProvider>
  </React.StrictMode>,
);
