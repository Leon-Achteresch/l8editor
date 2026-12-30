import { message } from "@tauri-apps/plugin-dialog";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";

const STOP_AND_OPEN = "Antwort stoppen und öffnen";
const ENDINGS = {
  quit: { when: "Beim Beenden", ok: "Stoppen und beenden" },
  restart: { when: "Beim Neustart", ok: "Stoppen und neu starten" },
};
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

function workingTitles() {
  const { answers, inApp } = useBackgroundAnswersStore.getState();
  return [...(inApp === null ? [] : [inApp]), ...answers.map(({ title }) => title)];
}

export function answersAreRunning() {
  return workingTitles().length > 0;
}

export async function confirmRunningAnswers(ending: keyof typeof ENDINGS) {
  const titles = workingTitles();
  if (!titles.length) return true;
  const { when, ok } = ENDINGS[ending];
  const names = titles.map((title) => `„${title}“`).join(", ");
  const choice = await message(`Die KI arbeitet noch an ${names}. ${when} bricht die Antwort ab, der Chat bleibt.`, {
    title: "KI-Studio", kind: "warning", buttons: { ok, cancel: "Weiterarbeiten" },
  });
  return choice === ok;
}
