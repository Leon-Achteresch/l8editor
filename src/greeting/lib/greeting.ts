import type { GreetingInput } from "@/greeting/types/greeting";
import { queryOptions, skipToken } from "@tanstack/react-query";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";

export const greetingInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use at most 80 characters."),
});

export async function greet(input: GreetingInput) {
  const args = greetingInputSchema.parse(input);

  if (!isTauri()) {
    throw new Error("Greeting is only available in the desktop app.");
  }

  try {
    const response = await invoke<unknown>("greet", args);
    return z.string().parse(response);
  } catch (error) {
    // Tauri commands may reject with strings instead of Error instances.
    throw error instanceof Error ? error : new Error(String(error));
  }
}

export function greetingQueryOptions(name: string | null) {
  const input = name === null ? null : greetingInputSchema.parse({ name });

  return queryOptions({
    queryKey: ["greeting", input?.name ?? null] as const,
    queryFn: input === null ? skipToken : () => greet(input),
    // Local IPC remains available when the device is offline.
    networkMode: "always",
    retry: false,
    staleTime: Infinity,
  });
}

export type { GreetingInput } from "@/greeting/types/greeting";
