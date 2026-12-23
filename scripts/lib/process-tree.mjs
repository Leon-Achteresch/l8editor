import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);
const MB = 2 ** 20;
const TICKS_PER_MS = 10_000;
const QUERY = `
$cpu = (Get-CimInstance Win32_PerfRawData_PerfOS_Processor -Filter "Name='_Total'")
$private = @{}
Get-CimInstance Win32_PerfRawData_PerfProc_Process -Property IDProcess,WorkingSetPrivate | ForEach-Object { $private[[string]$_.IDProcess] = $_.WorkingSetPrivate }
$items = Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId,Name,CommandLine,PrivatePageCount,WorkingSetSize,KernelModeTime,UserModeTime |
  ForEach-Object { @{ pid = $_.ProcessId; parent = $_.ParentProcessId; name = $_.Name; role = if ($_.CommandLine -match '--type=([a-z-]+)') { $Matches[1] } else { '' };
    committed = $_.PrivatePageCount; working = $_.WorkingSetSize; private = $private[[string]$_.ProcessId]; cpu = [uint64]$_.KernelModeTime + [uint64]$_.UserModeTime } }
@{ at = [DateTime]::UtcNow.Ticks; idle = $cpu.PercentProcessorTime; stamp = $cpu.Timestamp_Sys100NS; processes = $items } | ConvertTo-Json -Depth 3 -Compress`;

export async function processSnapshot() {
  const { stdout } = await run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", QUERY], { maxBuffer: 64 * MB });
  return JSON.parse(stdout);
}

export function processTree({ processes }, name) {
  const roots = processes.filter((entry) => entry.name === name);
  const found = new Map(roots.map((entry) => [entry.pid, entry]));
  for (let size = 0; size !== found.size;) {
    size = found.size;
    for (const entry of processes) if (found.has(entry.parent)) found.set(entry.pid, entry);
  }
  return [...found.values()];
}

export function memoryOf(tree) {
  const sum = (key) => Math.round(tree.reduce((total, entry) => total + Number(entry[key] ?? 0), 0) / MB);
  return {
    privateMb: sum("private"), committedMb: sum("committed"), workingMb: sum("working"),
    parts: tree.map((entry) => ({ name: entry.role || (entry.name === "msedgewebview2.exe" ? "browser" : "app"), privateMb: Math.round(Number(entry.private ?? 0) / MB) }))
      .sort((a, b) => b.privateMb - a.privateMb),
  };
}

export function cpuBetween(before, after, name) {
  const elapsed = (after.at - before.at) / TICKS_PER_MS;
  const earlier = new Map(processTree(before, name).map((entry) => [entry.pid, entry.cpu]));
  const parts = processTree(after, name).map((entry) => ({ name: entry.role || entry.name,
    percentOfCore: Math.round((entry.cpu - (earlier.get(entry.pid) ?? 0)) / TICKS_PER_MS / elapsed * 10_000) / 100 }));
  const machine = 100 * (1 - (after.idle - before.idle) / (after.stamp - before.stamp));
  return { percentOfCore: Math.round(parts.reduce((total, entry) => total + entry.percentOfCore, 0) * 100) / 100, parts, machinePercent: Math.round(machine) };
}
