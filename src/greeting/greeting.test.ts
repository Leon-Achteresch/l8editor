import { onlineManager } from "@tanstack/react-query";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/lib/query-client";
import { greet, greetingQueryOptions } from "./lib/greeting";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(), isTauri: vi.fn() }));

beforeEach(() => {
  vi.mocked(isTauri).mockReturnValue(true);
});

afterEach(() => onlineManager.setOnline(true));

describe("greeting data boundary", () => {
  it("rejects invalid input before calling native code", async () => {
    await expect(greet({ name: "   " })).rejects.toThrow("Enter a name.");
    await expect(greet({ name: "a".repeat(81) })).rejects.toThrow("Use at most 80 characters.");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("validates native responses and normalizes string rejections", async () => {
    vi.mocked(invoke).mockResolvedValueOnce({ unexpected: true });
    await expect(greet({ name: "Leon" })).rejects.toThrow();
    vi.mocked(invoke).mockRejectedValueOnce("Native command failed");
    await expect(greet({ name: "Leon" })).rejects.toThrow("Native command failed");
  });

  it("reports unavailable native commands in the browser", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    await expect(greet({ name: "Leon" })).rejects.toThrow("desktop app");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("uses one normalized cache entry and supports offline IPC", async () => {
    const client = createQueryClient();
    vi.mocked(invoke).mockResolvedValue("Hello, Leon!");
    onlineManager.setOnline(false);

    try {
      await expect(client.fetchQuery(greetingQueryOptions(" Leon "))).resolves.toBe("Hello, Leon!");
      await expect(client.fetchQuery(greetingQueryOptions("Leon"))).resolves.toBe("Hello, Leon!");
      expect(invoke).toHaveBeenCalledExactlyOnceWith("greet", { name: "Leon" });
    } finally {
      client.clear();
    }
  });
});
