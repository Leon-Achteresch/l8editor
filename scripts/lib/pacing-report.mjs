const MARKS = { passed: "BESTANDEN", limited: "EINGESCHRÄNKT", failed: "VERSTOSS" };
const PHASES = { fresh: "erster Start", cached: "fertiger Cache mit Schleife" };

const number = (value) => value.toLocaleString("de-DE", { maximumFractionDigits: 2 });
const known = (value, text) => Number.isFinite(value) ? text(value) : null;
const line = (parts) => `  ${parts.filter(Boolean).join(" · ")}`;
const hertz = (label) => (refreshMs) => refreshMs > 0 ? `${label} ${number(1000 / refreshMs)} Hz` : `${label} unbekannt`;

function report(title, { status, reasons }, details, changes) {
  return [`${MARKS[status]}  ${title}`, ...details, ...reasons.map((reason) => `  → ${reason}`),
    ...changes.length > 0 ? [line(["Vergleich mit vorher:", ...changes.map(({ label, unit, before, now }) => `${label} ${number(before)} → ${number(now)}${unit}`)])] : []].join("\n");
}

export function describePacing(result, verdict, changes) {
  const title = `${result.project} · ${number(result.fps)} FPS · ${PHASES[result.phase]}`;
  if (result.error) return report(title, verdict, [], []);
  return report(title, verdict, [
    line([known(result.onTime, (value) => `${number(value)} % pünktlich`), known(result.skipped, (value) => `${value} ausgelassen`), `${result.hangs} Hänger`,
      `P95 ${number(result.gapP95)} ms`, `größter Abstand ${number(result.gapMax)} ms`, known(result.slowestSecond, (value) => `schwächste Sekunde ${value} Bilder`)]),
    line([known(result.startupMs, (value) => `Start nach ${number(value)} ms`), known(result.preparedMs, (value) => `Cache fertig nach ${number(value)} ms`),
      result.truncated && "Cache voll, Bereich gekürzt", result.stalls > 0 && `${result.stalls}× nachgepuffert`, `Bild ${result.canvas[0]} × ${result.canvas[1]}`]),
    line([hertz("Bildschirm")(result.refreshMs), hertz("beim Abspielen")(result.playingRefreshMs), known(result.pixels?.difference, (value) => `Abweichung zur Referenz ${value} von 255`)]),
  ], changes);
}

export function describeDrag(result, verdict, changes) {
  const title = `${result.project} · ${result.mode}`;
  if (result.error) return report(title, verdict, [], []);
  return report(title, verdict, [
    line([`${result.images.count} Bilder`, `P95 ${number(result.images.p95)} ms`, `größter Abstand ${number(result.images.max)} ms`, known(result.firstImageMs, (value) => `erstes Bild nach ${number(value)} ms`)]),
    line([hertz("Bildschirm")(result.refreshMs), `Timerauflösung ${number(result.timerMs)} ms`, known(result.endDistance, (value) => `Endlage weicht um ${number(value)} px ab`)]),
  ], changes);
}
