import { MotionProvider } from "./providers/motion-provider";
import React from "react";
import ReactDOM from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { createQueryClient } from "@/lib/query-client";
import { AppProviders } from "@/providers/app-providers";
import { createAppRouter } from "@/router";
import { AuthProvider } from "@/auth/auth-provider";
import "./App.css";

const queryClient = createQueryClient();
const router = createAppRouter(queryClient);

ReactDOM.createRoot(document.getElementById("root") as HTMLElement).render(
  <React.StrictMode>
    <MotionProvider>
      <AuthProvider>
        <AppProviders queryClient={queryClient}>
          <RouterProvider router={router} />
        </AppProviders>
      </AuthProvider>
    </MotionProvider>
  </React.StrictMode>,
);
