import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useStudioStore } from "../lib/studio-store";
import { StudioSpeechModel } from "./StudioSpeechModel";

const engine = vi.hoisted(() => ({ busy: false, installed: false, calls: [] as string[] }));
vi.mock("@/editor/lib/engine", () => ({ engineCall: async (command: string) => {
  engine.calls.push(command);
  if (command === "speech.model.download") { engine.busy = true; return null; }
  return { models: [{ id: "whisper-small", name: "Whisper", size: 966_000_000, installed: engine.installed, recommended: true }], busy: engine.busy ? "whisper-small" : null, progress: engine.busy ? { fraction: 0.4 } : null, error: null };
} }));

const resume = vi.fn();
const settle = (milliseconds = 0) => act(async () => { await vi.advanceTimersByTimeAsync(milliseconds); });
const load = () => screen.queryByRole("button", { name: /Laden/ });

beforeEach(() => {
  vi.useFakeTimers();
  Object.assign(engine, { busy: false, installed: false, calls: [] });
  resume.mockReset();
  useStudioStore.setState({ continueWithSpeech: resume });
});
afterEach(() => vi.useRealTimers());

it("shows a running download after coming back and goes on by itself", async () => {
  const first = render(<StudioSpeechModel thread="a" />);
  await settle();
  act(() => load()?.click());
  await settle(1_000);
  first.unmount();
  render(<StudioSpeechModel thread="a" />);
  await settle();
  expect(load()).toBeNull();
  expect(screen.getByRole("progressbar")).toBeTruthy();
  Object.assign(engine, { busy: false, installed: true });
  await settle(1_000);
  expect(resume).toHaveBeenCalledTimes(1);
});

it("goes on by itself when the download ended while the user was away", async () => {
  const first = render(<StudioSpeechModel thread="b" />);
  await settle();
  act(() => load()?.click());
  await settle(1_000);
  first.unmount();
  Object.assign(engine, { busy: false, installed: true });
  const second = render(<StudioSpeechModel thread="b" />);
  await settle();
  expect(resume).toHaveBeenCalledTimes(1);
  second.unmount();
  render(<StudioSpeechModel thread="c" />);
  await settle();
  expect(resume).toHaveBeenCalledTimes(1);
  expect(screen.getByRole("button", { name: "Weitermachen" })).toBeTruthy();
});

it("goes on only in the chat that asked for the model", async () => {
  const asking = render(<StudioSpeechModel thread="d" />);
  await settle();
  act(() => load()?.click());
  await settle(1_000);
  asking.unmount();
  const other = render(<StudioSpeechModel thread="e" />);
  await settle();
  expect(screen.getByRole("progressbar")).toBeTruthy();
  Object.assign(engine, { busy: false, installed: true });
  await settle(1_000);
  expect(resume).not.toHaveBeenCalled();
  other.unmount();
  render(<StudioSpeechModel thread="d" />);
  await settle();
  expect(resume).toHaveBeenCalledTimes(1);
});
