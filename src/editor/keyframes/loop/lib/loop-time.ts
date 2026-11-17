// Keep sub-millisecond checks readable without exposing binary floating-point noise.
export function formatLoopTime(seconds:number) { return seconds.toFixed(9).replace(/(\.\d{3}\d*?)0+$/u,"$1"); }
