import { useQuery } from "@tanstack/react-query";
import { readDesktopInfo } from "../lib/desktop-info";

export function useDesktopInfo() {
  return useQuery({ queryKey: ["desktop", "info"], queryFn: readDesktopInfo, staleTime: Infinity, retry: false });
}
