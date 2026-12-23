export function installActionProbe() {
  if (window.__actionProbe) return;
  const probe = window.__actionProbe = { started: null, longest: 0, blocked: 0, commits: 0, ticks: [], recording: false };
  const begin = (event) => { if (probe.recording && probe.started === null) probe.started = event.timeStamp; };
  for (const type of ["pointerdown", "keydown"]) window.addEventListener(type, begin, { capture: true });
  new PerformanceObserver((list) => {
    if (!probe.recording) return;
    for (const entry of list.getEntries()) { probe.longest = Math.max(probe.longest, entry.duration); probe.blocked += entry.duration; }
  }).observe({ type: "longtask" });
  const tick = (now) => { if (probe.recording) probe.ticks.push(now); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}

export function startAction() {
  Object.assign(window.__actionProbe, { started: null, longest: 0, blocked: 0, ticks: [], recording: true });
}

export async function finishAction(condition, timeoutMs) {
  const probe = window.__actionProbe;
  const done = new Function(`return Boolean(${condition})`);
  const deadline = performance.now() + timeoutMs;
  const nextTask = () => new Promise((resolve) => { const channel = new MessageChannel(); channel.port1.onmessage = resolve; channel.port2.postMessage(null); });
  const paint = () => new Promise((resolve) => requestAnimationFrame(resolve));
  while (probe.started === null || !done()) {
    if (performance.now() > deadline) return { error: probe.started === null ? "Eingabe kam nicht an" : `Zeit abgelaufen: ${condition}` };
    await paint();
  }
  await nextTask();
  const ms = performance.now() - probe.started;
  probe.recording = false;
  return { ms, longest: probe.longest, blocked: probe.blocked };
}

export function finishScroll() {
  const probe = window.__actionProbe;
  probe.recording = false;
  return { gaps: probe.ticks.slice(1).map((time, index) => time - probe.ticks[index]), longest: probe.longest };
}

export function centerOf(selector, index = 0) {
  const target = document.querySelectorAll(selector)[index];
  if (!target) return null;
  target.scrollIntoView({ block: "nearest", inline: "nearest" });
  const box = target.getBoundingClientRect();
  return { x: box.x + Math.min(box.width / 2, 60), y: box.y + box.height / 2, disabled: Boolean(target.disabled) };
}
