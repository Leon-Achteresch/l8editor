import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";

export function useProjectThumbnailRefresh(generation: number, revision: number) {
  const client = useQueryClient();
  useEffect(() => {
    void client.invalidateQueries({ queryKey: ["project-thumbnail", generation] });
  }, [client, generation, revision]);
}
