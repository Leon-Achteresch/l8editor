import { isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect } from "react";
import { readStatus } from "../lib/collab-api";
import { seenSchema } from "../lib/collab-schema";
import { useCollabStore } from "../lib/collab-store";
import { mergeSeen, onlyConnected, peerPresences, sameMarks, selectionMarks } from "../lib/peer-presence";

function updateMarks() {
  const { status, marks } = useCollabStore.getState();
  const next = selectionMarks(peerPresences.get(), status.participants);
  if (!sameMarks(marks, next)) useCollabStore.setState({ marks: next });
}

async function refresh() {
  const status = await readStatus();
  const present = status.phase === "active" ? status.participants : [];
  useCollabStore.setState((state) => ({
    status,
    following: present.some((person) => person.id === state.following && person.connected) ? state.following : null,
    panelOpen: status.phase === "ended" || status.role === null ? false : state.panelOpen,
  }));
  const settling = status.phase === "active" && !present.length;
  if (!settling) peerPresences.set(onlyConnected(peerPresences.get(), present));
  updateMarks();
}

export function useCollabEvents() {
  useEffect(() => {
    if (!isTauri()) return;
    let disposed = false;
    const stops: (() => void)[] = [];
    const report = (cause: unknown) => console.error("Gemeinsame Sitzung:", cause);
    const subscribe = (subscription: Promise<() => void>) => subscription.then((stop) => { if (disposed) stop(); else stops.push(stop); }, report);
    subscribe(listen("collab:status", () => { refresh().catch(report); }));
    subscribe(listen<unknown>("collab:seen", (event) => {
      const seen = seenSchema.safeParse(event.payload);
      if (!seen.success) return report(seen.error);
      peerPresences.set(mergeSeen(peerPresences.get(), seen.data));
      updateMarks();
    }));
    refresh().catch(report);
    return () => { disposed = true; stops.forEach((stop) => stop()); };
  }, []);
}
