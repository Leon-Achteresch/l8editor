import { createFileRoute } from "@tanstack/react-router";
import { DesktopSettingsPage } from "@/features/desktop/desktop-settings-page";

export const Route = createFileRoute("/settings/desktop")({ component: DesktopSettingsPage });
