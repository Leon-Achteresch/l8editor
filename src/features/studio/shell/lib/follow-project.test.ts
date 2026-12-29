import { beforeEach, expect, it, vi } from "vitest";
import { useStudioStore } from "../../lib/studio-store";
import { FILM, INTRO, sampleProject, sampleThread, showStudio } from "../../test/studio-samples";
import { followProject } from "./follow-project";

const openThread = vi.fn(async (id: string) => { useStudioStore.setState({ activeThreadId: id }); });

beforeEach(() => {
  openThread.mockClear();
  showStudio([sampleProject("Film", FILM, [sampleThread("alt", FILM, 50), sampleThread("neu", FILM, 5), sampleThread("weg", FILM, 1, { archived: true })]), sampleProject("Intro", INTRO, [])]);
  useStudioStore.setState({ openThread });
});

it("shows the newest chat of the open project once and then leaves the chosen chat alone", () => {
  followProject(FILM);
  expect(openThread).toHaveBeenCalledExactlyOnceWith("neu");
  useStudioStore.setState({ activeThreadId: null, newThreadProject: null });
  followProject(FILM.toUpperCase().replaceAll("/", "\\"));
  expect(openThread).toHaveBeenCalledOnce();
  expect(useStudioStore.getState().newThreadProject).toBeNull();
});

it("prepares a new chat for an open project without chats", () => {
  followProject(INTRO);
  expect(openThread).not.toHaveBeenCalled();
  expect(useStudioStore.getState()).toMatchObject({ activeThreadId: null, newThreadProject: INTRO });
});

it("does not switch chats while an answer runs or without a saved project", () => {
  useStudioStore.setState({ runningThreadId: "alt" });
  followProject(FILM);
  useStudioStore.setState({ runningThreadId: null });
  followProject(null);
  expect(openThread).not.toHaveBeenCalled();
});
