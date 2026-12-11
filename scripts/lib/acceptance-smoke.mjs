import { spawn } from "node:child_process";

export const MCP_DISABLED_CODE = -32002;
const INITIALIZE_ID = 1;
const PROTOCOL_VERSION = "2025-06-18";
const RUN_TIMEOUT_MS = 15_000;
const VERSION_PATTERN = /^l8editor (\S+)$/m;

export function initializeRequest() {
  const params = { protocolVersion: PROTOCOL_VERSION, capabilities: {}, clientInfo: { name: "l8editor-acceptance", version: "1" } };
  return `${JSON.stringify({ jsonrpc: "2.0", id: INITIALIZE_ID, method: "initialize", params })}\n`;
}

function parseLine(line) {
  try {
    return JSON.parse(line);
  } catch {
    return null;
  }
}

export function mcpReplyOutcome(stdout) {
  const reply = stdout.split(/\r?\n/).map(parseLine).find((message) => message?.id === INITIALIZE_ID);
  if (!reply) return { problem: "--mcp hat nicht auf initialize geantwortet." };
  if (reply.result?.serverInfo) return { passed: "--mcp antwortet auf initialize." };
  if (reply.error?.code === MCP_DISABLED_CODE) return { passed: `--mcp antwortet mit ${MCP_DISABLED_CODE} (MCP aus).` };
  return { problem: `--mcp antwortet unerwartet: ${JSON.stringify(reply)}` };
}

export function versionOutcome(stdout, expected) {
  const actual = stdout.match(VERSION_PATTERN)?.[1];
  if (!actual) return { problem: "--version liefert keine Version." };
  if (actual !== expected) return { problem: `Version ${actual} statt ${expected}.` };
  return { passed: `Version ${actual}.` };
}

export function runBinary(binary, args, input = "", timeoutMs = RUN_TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, timeoutMs);
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({ stdout, stderr, code, signal, timedOut });
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

async function check(flag, run, describe) {
  try {
    const output = await run();
    if (output.timedOut) return { problem: `${flag}: Zeitüberschreitung.` };
    if (output.code !== 0) return { problem: `${flag}: beendet mit ${output.code ?? output.signal}. ${output.stderr ?? ""}`.trim() };
    return describe(output);
  } catch (error) {
    return { problem: `${flag}: Start fehlgeschlagen (${error.message}).` };
  }
}

export async function acceptanceSmoke(binary, expectedVersion, run = runBinary) {
  const version = await check("--version", () => run(binary, ["--version"]), ({ stdout }) => versionOutcome(stdout, expectedVersion));
  const mcp = await check("--mcp", () => run(binary, ["--mcp"], initializeRequest()), ({ stdout }) => mcpReplyOutcome(stdout));
  return [version, mcp];
}
