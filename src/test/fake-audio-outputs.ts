import { vi } from "vitest";

export function fakeAudioOutputs(ids: string[]) {
  let connected = ids;
  const devices = new EventTarget();
  const enumerateDevices = async () => [
    { kind: "audioinput", deviceId: "mic", label: "Mikrofon" },
    { kind: "audiooutput", deviceId: "default", label: "Standard" },
    ...connected.map((id) => ({ kind: "audiooutput", deviceId: id, label: `Gerät ${id}` })),
  ];
  vi.stubGlobal("navigator", Object.create(navigator, { mediaDevices: { value: Object.assign(devices, { enumerateDevices }) } }));
  class Context {
    static opened: Context[] = [];
    state = "running";
    sampleRate = 48_000;
    sinkId = "";
    constructor() { Context.opened.push(this); }
    async setSinkId(id: string) {
      if (id && !connected.includes(id)) throw new DOMException("missing", "NotFoundError");
      this.sinkId = id;
    }
  }
  vi.stubGlobal("AudioContext", Context);
  return {
    opened: Context.opened,
    connect(next: string[]) {
      connected = next;
      devices.dispatchEvent(new Event("devicechange"));
    },
  };
}
