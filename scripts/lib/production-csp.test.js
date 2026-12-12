// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { productionCspProblems } from "./production-csp.mjs";

const strict = "default-src 'self'; script-src 'self'; connect-src ipc: http://ipc.localhost; object-src 'none'";
const withCsp = (csp) => ({ app: { security: { csp } } });

describe("production CSP check", () => {
  it("accepts the shipped configuration", () => {
    const config = JSON.parse(readFileSync(new URL("../../src-tauri/tauri.conf.json", import.meta.url), "utf8"));
    expect(productionCspProblems(config)).toEqual([]);
  });

  it("accepts a strict policy as string or object", () => {
    expect(productionCspProblems(withCsp(strict))).toEqual([]);
    expect(productionCspProblems(withCsp({ "default-src": "'self'", "connect-src": ["ipc:"], "object-src": "'none'" }))).toEqual([]);
  });

  it("fails without a policy", () => {
    expect(productionCspProblems(withCsp(null))).toEqual(["app.security.csp fehlt."]);
    expect(productionCspProblems({})).toEqual(["app.security.csp fehlt."]);
  });

  it("rejects inline or evaluated scripts", () => {
    expect(productionCspProblems(withCsp(strict.replace("script-src 'self'", "script-src 'self' 'unsafe-inline' 'unsafe-eval'")))).toEqual([
      "script-src erlaubt 'unsafe-inline'.",
      "script-src erlaubt 'unsafe-eval'.",
    ]);
  });

  it("rejects network targets beyond the IPC bridge", () => {
    expect(productionCspProblems(withCsp(strict.replace("http://ipc.localhost", "https://api.anthropic.com")))).toEqual([
      "connect-src erlaubt https://api.anthropic.com.",
    ]);
  });
});

describe("production CSP check against bypasses", () => {
  it("reads directives case-insensitively", () => {
    expect(productionCspProblems(withCsp(strict.replace("script-src 'self'", "Script-Src 'UNSAFE-INLINE'")))).toEqual(["script-src erlaubt 'unsafe-inline'."]);
  });

  it("judges a repeated directive by its first occurrence, like the browser", () => {
    expect(productionCspProblems(withCsp(`script-src 'unsafe-eval'; ${strict}`))).toEqual(["script-src erlaubt 'unsafe-eval'."]);
  });

  it("checks element, attribute and worker script directives", () => {
    expect(productionCspProblems(withCsp(`${strict}; script-src-elem 'self' 'unsafe-inline'; worker-src blob:`))).toEqual([
      "script-src-elem erlaubt 'unsafe-inline'.",
      "worker-src erlaubt blob:.",
    ]);
  });
});
