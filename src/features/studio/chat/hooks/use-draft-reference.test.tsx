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
