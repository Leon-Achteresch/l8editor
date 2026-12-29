import { useEffect, useEffectEvent } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useProjectStore } from "@/stores/project-store";
import { engineCall } from "../../lib/engine";
import { nextWaveformSlice, readWaveformSlice, sharedWaveform, WAVEFORM_RATE, WAVEFORM_SLICE_SECONDS } from "../lib/waveform-peaks";
import type { WaveformClip } from "../types/waveform";

export function useWaveform(clip: WaveformClip, paused: boolean) {
  const epoch = useProjectStore((state) => state.epoch);
  const query = useInfiniteQuery({
    queryKey: ["engine", "waveform", epoch, clip.item, clip.soundSource],
    queryFn: async ({ pageParam }) => readWaveformSlice(await engineCall("audio.peaks", { item: clip.item, from: pageParam, to: pageParam + WAVEFORM_SLICE_SECONDS, rate: WAVEFORM_RATE })),
    initialPageParam: 0,
    getNextPageParam: nextWaveformSlice,
    enabled: !paused,
    retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const loadNext = useEffectEvent(() => { void query.fetchNextPage({ cancelRefetch: false }); });
  const more = !paused && query.hasNextPage && !query.isFetching && !query.isError;
  useEffect(() => { if (more) loadNext(); }, [more, query.data?.pages.length]);
  return query.data ? sharedWaveform(query.data.pages) : null;
}
