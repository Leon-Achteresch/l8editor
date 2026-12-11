// @vitest-environment node
import { describe, expect, it } from "vitest";
import { acceptanceSmoke, initializeRequest, mcpReplyOutcome, MCP_DISABLED_CODE, runBinary, versionOutcome } from "./acceptance-smoke.mjs";

const reply = (message) => `${JSON.stringify({ jsonrpc: "2.0", id: 1, ...message })}\n`;

describe("acceptance smoke checks", () => {
  it("sends one initialize request per line", () => {
    const request = JSON.parse(initializeRequest());
    expect(initializeRequest().endsWith("\n")).toBe(true);
    expect(request).toMatchObject({ jsonrpc: "2.0", id: 1, method: "initialize" });
  });

  it("accepts an initialize result or the disabled error", () => {
    expect(mcpReplyOutcome(reply({ result: { serverInfo: { name: "l8engine" } } }))).toHaveProperty("passed");
    expect(mcpReplyOutcome(reply({ error: { code: MCP_DISABLED_CODE, message: "aus" } }))).toHaveProperty("passed");
  });

  it("rejects missing, foreign or unexpected replies", () => {
    expect(mcpReplyOutcome("")).toHaveProperty("problem");
    expect(mcpReplyOutcome("log line\n")).toHaveProperty("problem");
    expect(mcpReplyOutcome(`${JSON.stringify({ jsonrpc: "2.0", id: 2, result: { serverInfo: {} } })}\n`)).toHaveProperty("problem");
    expect(mcpReplyOutcome(reply({ error: { code: -32601, message: "x" } }))).toHaveProperty("problem");
  });

  it("compares the reported version with the release", () => {
    expect(versionOutcome("l8editor 1.5.0\n", "1.5.0")).toEqual({ passed: "Version 1.5.0." });
    expect(versionOutcome("l8editor 1.4.1\r\n", "1.5.0")).toEqual({ problem: "Version 1.4.1 statt 1.5.0." });
    expect(versionOutcome("", "1.5.0")).toHaveProperty("problem");
  });

  it("runs both checks against the binary", async () => {
    const calls = [];
    const run = async (binary, args, input) => {
      calls.push({ binary, args, input });
      return args[0] === "--version" ? { stdout: "l8editor 1.5.0\n" } : { stdout: reply({ error: { code: MCP_DISABLED_CODE } }) };
    };
    const outcomes = await acceptanceSmoke("/app/l8editor", "1.5.0", run);
    expect(outcomes.every((outcome) => outcome.passed)).toBe(true);
    expect(calls.map((call) => call.args)).toEqual([["--version"], ["--mcp"]]);
    expect(calls[1].input).toBe(initializeRequest());
  });

  it("reports a binary that cannot start or hangs", async () => {
    const outcomes = await acceptanceSmoke("/missing", "1.5.0", async (_, args) => {
      if (args[0] === "--version") throw new Error("ENOENT");
      return { stdout: "", timedOut: true };
    });
    expect(outcomes).toEqual([{ problem: "--version: Start fehlgeschlagen (ENOENT)." }, { problem: "--mcp: Zeitüberschreitung." }]);
  });

  it("pipes input to a real process and collects its output", async () => {
    const echo = "process.stdin.pipe(process.stdout)";
    const { stdout, timedOut } = await runBinary(process.execPath, ["-e", echo], initializeRequest());
    expect(timedOut).toBe(false);
    expect(stdout).toBe(initializeRequest());
  });

  it("stops a process that does not exit", async () => {
    const { timedOut } = await runBinary(process.execPath, ["-e", "setInterval(() => {}, 1000)"], "", 200);
    expect(timedOut).toBe(true);
  });
});
