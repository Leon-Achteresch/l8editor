import { createFileRoute } from "@tanstack/react-router";
import { LicenseSettingsPage } from "@/features/license/license-settings-page";

export const Route = createFileRoute("/settings/license")({ component: LicenseSettingsPage });
