import { message } from "@tauri-apps/plugin-dialog";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";

const STOP_AND_OPEN = "Antwort stoppen und öffnen";
const STOP_AND_QUIT = "Stoppen und beenden";
const pathKey = (path: string) => path.replaceAll("\\", "/").toLowerCase();

export async function mayOpenProject(path: unknown) {
  if (typeof path !== "string") return true;
  const answer = useBackgroundAnswersStore.getState().answers.find(({ project }) => pathKey(project) === pathKey(path));
  if (!answer) return true;
  const choice = await message(`Die KI arbeitet gerade an „${answer.title}“. Danach kannst du das Projekt wie gewohnt öffnen.`, {
    title: "KI-Studio", kind: "info", buttons: { ok: STOP_AND_OPEN, cancel: "Warten" },
  });
  if (choice !== STOP_AND_OPEN) return false;
  await answer.stop();
  return true;
}

export async function confirmBackgroundAnswers() {
  const { answers } = useBackgroundAnswersStore.getState();
  if (!answers.length) return true;
  const names = answers.map(({ title }) => `„${title}“`).join(", ");
  const choice = await message(`Die KI arbeitet noch an ${names}. Beim Beenden bricht die Antwort ab, der Chat bleibt.`, {
    title: "KI-Studio", kind: "warning", buttons: { ok: STOP_AND_QUIT, cancel: "Weiterarbeiten" },
  });
  return choice === STOP_AND_QUIT;
}
