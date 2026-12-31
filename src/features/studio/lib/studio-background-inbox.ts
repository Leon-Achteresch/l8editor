import type { StudioDesk } from "../types/studio-desk";
import { createInbox } from "./studio-inbox";
import { backgroundEventSchema } from "./studio-schemas";

const BACKGROUND_EVENT = "studio:background";

export function createBackgroundInbox({ read, changeRun }: StudioDesk) {
  return createInbox(BACKGROUND_EVENT, (payload) => {
    const event = backgroundEventSchema.safeParse(payload);
    const run = event.success ? read().background[event.data.thread] : undefined;
    if (!event.success || run?.place !== "background") return;
    const { state } = event.data;
    changeRun(run.answer, { engine: state === "opening" || state === "saving" ? state : null });
  });
}
