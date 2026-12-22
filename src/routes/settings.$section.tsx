import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { settingsSection } from "@/features/settings/lib/settings-section";
import { SettingsPage } from "@/features/settings/settings-page";

export const Route = createFileRoute("/settings/$section")({
  validateSearch: z.object({ setting: z.string().optional().catch(undefined) }),
  beforeLoad: ({ params }) => {
    const section = settingsSection(params.section);
    if (section !== params.section) throw redirect({ to: "/settings/$section", params: { section }, replace: true });
    return { section };
  },
  component: SettingsRoute,
});

function SettingsRoute() {
  const { section } = Route.useRouteContext();
  const { setting } = Route.useSearch();
  return <SettingsPage section={section} setting={setting} />;
}
