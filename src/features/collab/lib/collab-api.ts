import { invoke, isTauri } from "@tauri-apps/api/core";
import { z } from "zod";
import type { Participant, Presence } from "../types/collab";
import { networkSchema, statusSchema } from "./collab-schema";
import { IDLE_STATUS } from "./idle-status";

export async function readStatus() {
  return isTauri() ? statusSchema.parse(await invoke<unknown>("collab_status")) : IDLE_STATUS;
}

export async function readNetworks() {
  return isTauri() ? z.array(networkSchema).parse(await invoke<unknown>("collab_networks")) : [];
}

export const startSession = (name: string, address: string | null) => invoke<void>("collab_start", { name, address });
export const joinSession = (name: string, code: string) => invoke<void>("collab_join", { name, code });
export const renewCode = () => invoke<void>("collab_invite");
export const setRole = (id: number, role: Participant["role"]) => invoke<void>("collab_role", { id, role });
export const removeParticipant = (id: number) => invoke<void>("collab_remove", { id });
export const takeBackChanges = (id: number) => invoke<boolean>("collab_take_back", { id });
export const leaveSession = () => invoke<void>("collab_leave");
export const closeSession = () => invoke<void>("collab_close");
export const showPresence = (presence: Presence | null) => invoke<void>("collab_show", { presence });
