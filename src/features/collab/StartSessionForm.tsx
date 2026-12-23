import { useState } from "react";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { useCollabAction } from "./hooks/use-collab-action";
import { useNetworks } from "./hooks/use-networks";
import { startSession } from "./lib/collab-api";
import { useCollabStore } from "./lib/collab-store";
import type { CollabFormProps } from "./types/view";

export function StartSessionForm({ name, onDone }: CollabFormProps) {
  const networks = useNetworks();
  const [chosen, setChosen] = useState("");
  const { pending, error, run } = useCollabAction();
  const address = networks.some((network) => network.address === chosen) ? chosen : networks[0]?.address ?? "";
  const start = async () => {
    if (!await run(() => startSession(name, address || null))) return;
    onDone();
    useCollabStore.setState({ panelOpen: true });
  };
  return <form className="collab-form" onSubmit={(event) => { event.preventDefault(); void start(); }}>
    <p className="studio-note">Du bekommst einen Code zum Weitergeben. Gespeichert wird nur bei dir.</p>
    {networks.length > 1 && <label className="studio-field">Netzwerk<StudioSelect aria-label="Netzwerk" value={address} disabled={pending} onValueChange={setChosen}
      options={networks.map((network) => ({ value: network.address, label: `${network.name} · ${network.address}` }))} /></label>}
    {error && <p role="alert" className="studio-error">{error}</p>}
    <Button type="submit" disabled={pending || !name.trim()}>{pending ? "Wird gestartet …" : "Sitzung starten"}</Button>
  </form>;
}
