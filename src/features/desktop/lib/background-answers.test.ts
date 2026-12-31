import { message } from "@tauri-apps/plugin-dialog";
import { beforeEach, expect, it, vi } from "vitest";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";
import { answersAreRunning, confirmRunningAnswers, mayOpenProject } from "./background-answers";

vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn() }));

const stop = vi.fn(() => Promise.resolve());

beforeEach(() => {
  vi.clearAllMocks();
  useBackgroundAnswersStore.setState({ answers: [{ project: "C:\\Videos\\Intro\\Intro.l8", title: "Logo fliegt ein", stop }], inApp: null });
});

it("opens a project nobody works on without asking", async () => {
  expect(await mayOpenProject("C:/Videos/Film/Film.l8")).toBe(true);
  expect(message).not.toHaveBeenCalled();
});

it("keeps a project closed while its answer goes on", async () => {
  vi.mocked(message).mockResolvedValue("Warten");
  expect(await mayOpenProject("c:/videos/intro/intro.l8")).toBe(false);
  expect(stop).not.toHaveBeenCalled();
});

it("opens the project only after its answer has stopped", async () => {
  vi.mocked(message).mockResolvedValue("Antwort stoppen und öffnen");
  let stopped = () => {};
  stop.mockReturnValue(new Promise<void>((done) => { stopped = done; }));
  const opened = vi.fn();
  const opening = mayOpenProject("C:/Videos/Intro/Intro.l8").then(opened);
  await vi.waitFor(() => expect(stop).toHaveBeenCalledOnce());
  expect(opened).not.toHaveBeenCalled();
  stopped();
  await opening;
  expect(opened).toHaveBeenCalledWith(true);
});

it("names every working chat before the app quits or starts again", async () => {
  vi.mocked(message).mockResolvedValue("Weiterarbeiten");
  useBackgroundAnswersStore.setState({ inApp: "Kaffee fließt" });
  expect(answersAreRunning()).toBe(true);
  expect(await confirmRunningAnswers("quit")).toBe(false);
  expect(vi.mocked(message).mock.calls[0][0]).toContain("„Kaffee fließt“, „Logo fliegt ein“. Beim Beenden");
  vi.mocked(message).mockResolvedValue("Stoppen und neu starten");
  expect(await confirmRunningAnswers("restart")).toBe(true);
  useBackgroundAnswersStore.setState({ answers: [], inApp: null });
  expect(answersAreRunning()).toBe(false);
  expect(await confirmRunningAnswers("quit")).toBe(true);
  expect(message).toHaveBeenCalledTimes(2);
});
