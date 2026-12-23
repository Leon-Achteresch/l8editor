import { isTauri } from "@tauri-apps/api/core";
import { useEffect } from "react";
import { toast } from "@/lib/toast";
import { errorMessage } from "@/lib/error-message";
import { migrateLegacyAnthropicKey } from "../lib/ai-keys";

export function useLegacyKeyMigration() {
  useEffect(() => {
    if (!isTauri()) return;
    migrateLegacyAnthropicKey().catch((cause: unknown) => {
      toast.error(errorMessage(cause, "Der Anthropic-API-Key konnte nicht in den Schlüsselbund übernommen werden."));
    });
  }, []);
}
