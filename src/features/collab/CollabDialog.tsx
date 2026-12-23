import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { JoinSessionForm } from "./JoinSessionForm";
import { StartSessionForm } from "./StartSessionForm";
import { useCollabStore } from "./lib/collab-store";
import { NAME_LIMIT, readName, saveName } from "./lib/participant-name";

export function CollabDialog() {
  const open = useCollabStore((state) => state.dialogOpen);
  const [name, setName] = useState(readName);
  const close = () => useCollabStore.setState({ dialogOpen: false });
  return <Dialog open={open} onOpenChange={(next) => { if (!next) close(); }}>
    <DialogContent size="sm" className="collab-dialog">
      <DialogHeader>
        <DialogTitle>Gemeinsam bearbeiten <Badge variant="secondary">Experimentell</Badge></DialogTitle>
        <DialogDescription>Direkt zwischen euren Rechnern im selben Netzwerk, verschlüsselt und ohne Server. Nutze es nur mit Personen, denen du vertraust.</DialogDescription>
      </DialogHeader>
      <label className="studio-field">Dein Name<Input value={name} maxLength={NAME_LIMIT} autoComplete="off" placeholder="So sehen dich die anderen" onChange={(event) => { setName(event.target.value); saveName(event.target.value); }} /></label>
      <Tabs defaultValue="start">
        <TabsList><TabsTrigger value="start">Einladen</TabsTrigger><TabsTrigger value="join">Beitreten</TabsTrigger></TabsList>
        <TabsContent value="start"><StartSessionForm name={name} onDone={close} /></TabsContent>
        <TabsContent value="join"><JoinSessionForm name={name} onDone={close} /></TabsContent>
      </Tabs>
    </DialogContent>
  </Dialog>;
}
