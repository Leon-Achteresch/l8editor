import { isMacApp } from "@/features/shell/lib/window-platform";

const BARELY_AUDIBLE = 0.0005;
const LOW_HZ = 30;

function report(cause: unknown) {
  console.warn("Die Szene rechnet im Hintergrund womöglich langsamer.", cause);
}

export function keepAwake(): () => void {
  if (!isMacApp()) return () => undefined;
  let context: AudioContext | null = null;
  const close = () => { context?.close().catch(report); };
  try {
    context = new AudioContext();
    const tone = context.createOscillator();
    const volume = context.createGain();
    volume.gain.value = BARELY_AUDIBLE;
    tone.frequency.value = LOW_HZ;
    tone.connect(volume).connect(context.destination);
    tone.start();
    context.resume().catch(report);
  } catch (cause) { report(cause); }
  return close;
}
