// @vitest-environment jsdom
import { fireEvent, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWebviewInteractions } from "./use-webview-interactions";

afterEach(() => vi.restoreAllMocks());

describe("webview interactions", () => {
  it("suppresses the native context menu while allowing application handlers", () => {
    renderHook(() => useWebviewInteractions());
    const handler = vi.fn();
    const target = document.createElement("div");
    document.body.append(target);
    target.addEventListener("contextmenu", handler);
    expect(fireEvent.contextMenu(target)).toBe(false);
    expect(handler).toHaveBeenCalledOnce();
    target.remove();
  });

  it("copies from the focused input on Ctrl+C", () => {
    const copy = vi.fn(() => true);
    Object.defineProperty(document, "execCommand", { configurable: true, value: copy });
    renderHook(() => useWebviewInteractions());
    const input = document.createElement("input");
    document.body.append(input);
    input.value = "selected text";
    input.focus();
    input.select();
    expect(fireEvent.keyDown(input, { key: "c", ctrlKey: true })).toBe(false);
    expect(copy).toHaveBeenCalledWith("copy");
    expect(input.selectionEnd).toBe(input.value.length);
    input.remove();
  });

  it("leaves native shortcuts and unsuccessful copy attempts available", () => {
    const copy = vi.fn(() => false);
    Object.defineProperty(document, "execCommand", { configurable: true, value: copy });
    renderHook(() => useWebviewInteractions());
    expect(fireEvent.keyDown(document, { key: "c", metaKey: true })).toBe(true);
    expect(fireEvent.keyDown(document, { key: "c", ctrlKey: true, altKey: true })).toBe(true);
    expect(copy).not.toHaveBeenCalled();
    expect(fireEvent.keyDown(document, { key: "c", ctrlKey: true })).toBe(true);
    expect(copy).toHaveBeenCalledOnce();
  });

  it("removes its handlers on unmount", () => {
    const { unmount } = renderHook(() => useWebviewInteractions());
    unmount();
    expect(fireEvent.contextMenu(document)).toBe(true);
  });
});
