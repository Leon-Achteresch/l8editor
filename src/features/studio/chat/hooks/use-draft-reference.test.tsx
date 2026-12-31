import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { initialStudioData } from "../../lib/studio-state";
import { useStudioStore } from "../../lib/studio-store";
import { StudioPaneContext } from "../lib/studio-pane";
import { useDraftReference } from "./use-draft-reference";

const reference = vi.hoisted(() => ({ current: { video: null as object | null, wish: "", clear: () => {} } }));
vi.mock("@/features/ai-chat/reference/hooks/use-reference-video", () => ({ useReferenceVideo: () => reference.current }));
vi.mock("@/features/ai-chat/reference/lib/reference-message", () => ({ referenceText: () => "Im Stil von Clip", sentSheet: () => null }));

it("puts the finished reference into the draft of its own chat, also when the other one has the focus", () => {
  useStudioStore.setState({ ...initialStudioData(), activeThreadId: "links", beside: { thread: "rechts", project: null, side: "right" } });
  const wrapper = ({ children }: { children: ReactNode }) => <StudioPaneContext value="beside">{children}</StudioPaneContext>;
  const { rerender } = renderHook(() => useDraftReference(), { wrapper });
  reference.current = { ...reference.current, video: {} };
  act(() => rerender());
  const { draft, drafts } = useStudioStore.getState();
  expect(draft.reference).toBeNull();
  expect(drafts.rechts?.reference).toEqual({ text: "Im Stil von Clip", image: null });
});

it("never carries a reference into the chat that is opened next", () => {
  useStudioStore.setState({ ...initialStudioData(), activeThreadId: "a" });
  reference.current = { ...reference.current, video: {} };
  const { rerender } = renderHook(() => useDraftReference());
  expect(useStudioStore.getState().draft.reference).not.toBeNull();
  act(() => useStudioStore.setState(({ draft }) => ({ activeThreadId: "b", drafts: { a: draft }, draft: initialStudioData().draft })));
  act(() => rerender());
  expect(useStudioStore.getState().draft.reference).toBeNull();
  expect(useStudioStore.getState().drafts.a?.reference).not.toBeNull();
});

it("leaves the emptied draft empty once a new video got its chat", () => {
  useStudioStore.setState({ ...initialStudioData(), activeThreadId: null });
  reference.current = { ...reference.current, video: {} };
  const { rerender } = renderHook(() => useDraftReference());
  act(() => useStudioStore.setState({ activeThreadId: "neu", draft: initialStudioData().draft }));
  act(() => rerender());
  expect(useStudioStore.getState().draft.reference).toBeNull();
});
