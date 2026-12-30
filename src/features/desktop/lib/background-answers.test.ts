import { message } from "@tauri-apps/plugin-dialog";
import { beforeEach, expect, it, vi } from "vitest";
import { useBackgroundAnswersStore } from "@/stores/background-answers-store";
import { confirmBackgroundAnswers, mayOpenProject } from "./background-answers";

vi.mock("@tauri-apps/plugin-dialog", () => ({ message: vi.fn() }));

const stop = vi.fn(() => Promise.resolve());

beforeEach(() => {
  vi.clearAllMocks();
  useBackgroundAnswersStore.setState({ answers: [{ project: "C:\\Videos\\Intro\\Intro.l8", title: "Logo fliegt ein", stop }] });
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

it("names the working chats before the app quits", async () => {
  vi.mocked(message).mockResolvedValue("Weiterarbeiten");
  expect(await confirmBackgroundAnswers()).toBe(false);
  expect(vi.mocked(message).mock.calls[0][0]).toContain("„Logo fliegt ein“");
  useBackgroundAnswersStore.setState({ answers: [] });
  expect(await confirmBackgroundAnswers()).toBe(true);
});
