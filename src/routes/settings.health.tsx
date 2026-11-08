import { createFileRoute } from "@tanstack/react-router";
import { HealthPage } from "@/features/settings/health-page";

export const Route = createFileRoute("/settings/health")({
  component: HealthPage,
});
