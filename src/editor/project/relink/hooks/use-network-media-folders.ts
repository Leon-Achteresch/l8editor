import { useMutation } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { allowedMediaStatus, allowMediaFolder, networkFolders } from "../lib/network-media";
import type { NetworkMediaFoldersProps } from "../types/relink";
import { useMissingMedia } from "./use-missing-media";

export function useNetworkMediaFolders({ generation, execute }: NetworkMediaFoldersProps) {
  const { missing, refresh } = useMissingMedia(generation);
  const allowing = useMutation({
    networkMode: "always",
    mutationFn: async (folder: string) => {
      const checked = await allowMediaFolder(folder);
      await execute("project.summary");
      return checked;
    },
    onSuccess: refresh,
  });
  return {
    folders: networkFolders(missing),
    status: allowing.data ? allowedMediaStatus(allowing.data) : null,
    error: allowing.error ? errorMessage(allowing.error, "Ordner nicht zugelassen.") : null,
    pending: allowing.isPending,
    allow: (folder: string) => allowing.mutate(folder),
  };
}
