import { expect, it, vi } from "vitest";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { cancelTracking } from "./tracking-cancellation";
vi.mock("@tauri-apps/api/core",()=>({invoke:vi.fn(),isTauri:vi.fn(()=>true)}));
it("cancels only the requested native ID and preserves a late acknowledgement",async()=>{
  vi.mocked(invoke).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
  expect(await cancelTracking("first")).toBe(true);expect(await cancelTracking("late")).toBe(false);
  expect(invoke).toHaveBeenNthCalledWith(1,"l8engine_cancel_tracking",{id:"first"});
  expect(invoke).toHaveBeenNthCalledWith(2,"l8engine_cancel_tracking",{id:"late"});
});
it("rejects malformed replies and propagates transport errors for retry",async()=>{
  vi.mocked(invoke).mockResolvedValueOnce({accepted:true}).mockRejectedValueOnce(new Error("Disconnected"));
  await expect(cancelTracking("first")).rejects.toThrow("Ungültige Tracking-Antwort");
  await expect(cancelTracking("first")).rejects.toThrow("Disconnected");
});
it("keeps native cancellation out of browser-only sessions",async()=>{
  vi.mocked(isTauri).mockReturnValueOnce(false);
  await expect(cancelTracking("first")).rejects.toThrow("Desktop-App");
  expect(invoke).not.toHaveBeenCalled();
});
