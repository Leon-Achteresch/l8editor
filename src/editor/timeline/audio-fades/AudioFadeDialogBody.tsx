import { useId } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { errorMessage } from "@/lib/error-message";
import { AudioFadeForm } from "./AudioFadeForm";
import { readFadeState } from "./lib/audio-fades";
import type { AudioFadeDialogBodyProps } from "./types/audio-fades";

export function AudioFadeDialogBody(props: AudioFadeDialogBodyProps) {
  const session = useId();
  const query = useQuery({
    queryKey: ["audio-fades", session, props.target], queryFn: () => readFadeState(props.target),
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  if (query.isPending || query.isFetching) return <p role="status" className="text-xs text-muted-foreground">Clipzustand wird geladen …</p>;
  const reload = () => { void query.refetch(); };
  if (query.isError) return <div className="grid justify-items-start gap-3">
    <p role="alert" className="text-xs text-destructive">{errorMessage(query.error, "Audiofades sind nicht verfügbar.")}</p>
    <Button variant="outline" size="sm" disabled={props.disabled} onClick={reload}>Neu laden</Button>
  </div>;
  return <AudioFadeForm {...props} state={query.data} reload={reload} />;
}
