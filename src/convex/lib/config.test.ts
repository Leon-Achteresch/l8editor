import { describe, expect, it } from "vitest";
import { readConvexConfig } from "./config";

describe("Convex deployment configuration", () => {
  it.each([undefined, ""])("reports required configuration as missing (%s)", (value) => {
    expect(readConvexConfig(value)).toEqual({ status: "missing" });
  });
  it.each(["https://example.convex.cloud", "http://127.0.0.1:3210"])("accepts cloud and local deployments (%s)", (url) => {
    expect(readConvexConfig(url)).toEqual({ status: "configured", url });
  });
  it.each([null, 42, "garbage", "ftp://example.com", "http://example.com", "https://example.convex.site", "https://user:password@example.com", "https://example.com/api", "https://example.com?key=secret"])("rejects malformed configuration without exposing its value (%s)", (value) => {
    expect(readConvexConfig(value)).toEqual({ status: "invalid" });
  });
});
