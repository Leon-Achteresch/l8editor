import { createFileRoute } from "@tanstack/react-router";
import { DevPage } from "@/features/dev/DevPage";

export const Route = createFileRoute("/dev")({ component: DevPage });
