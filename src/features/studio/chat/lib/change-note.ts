import { samePath } from "../../lib/studio-lists";
import type { StudioProject, StudioThread } from "../../types/studio-thread";

export function changeNote(thread: StudioThread, version: string, projects: StudioProject[]) {
  const known = thread.versions.find(({ id }) => id === version);
  if (!known) return null;
  const others = projects.filter(({ path }) => samePath(path, thread.project)).flatMap(({ threads }) => threads).filter(({ id }) => id !== thread.id);
  const byAi = thread.answers.some(({ end }) => end > known.end) || others.some(({ updatedAt }) => updatedAt > known.createdAt);
  return byAi ? "Seitdem geändert" : "Seitdem von Hand geändert";
}
