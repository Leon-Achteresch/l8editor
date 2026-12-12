import { invoke, isTauri } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import { z } from "zod";
import type { LicenseStatus } from "../types/license-status";

const LICENSE_FILTERS = [{ name: "l8editor-Lizenz", extensions: ["json", "l8license"] }];

const statusSchema = z.discriminatedUnion("state", [
  z.object({ state: z.literal("selfBuilt") }),
  z.object({ state: z.literal("licensed"), email: z.string(), updatesUntil: z.string() }),
  z.object({ state: z.literal("trial"), daysLeft: z.number().int().nonnegative(), licenseProblem: z.string().optional() }),
  z.object({ state: z.literal("expired"), licenseProblem: z.string().optional() }),
]);

export function hasPro(status: LicenseStatus) {
  return status.state !== "expired";
}

export async function readLicenseStatus(): Promise<LicenseStatus | null> {
  if (!isTauri()) return null;
  return statusSchema.parse(await invoke<unknown>("license_status"));
}

export async function activateLicense(key: string): Promise<LicenseStatus> {
  return statusSchema.parse(await invoke<unknown>("license_activate", { key }));
}

export async function importLicenseFile(): Promise<LicenseStatus | null> {
  const path = await open({ title: "Lizenzdatei laden", filters: LICENSE_FILTERS, multiple: false, directory: false });
  if (typeof path !== "string") return null;
  return statusSchema.parse(await invoke<unknown>("license_import", { path }));
}

export async function openPurchase() {
  await invoke("license_open_purchase");
}
