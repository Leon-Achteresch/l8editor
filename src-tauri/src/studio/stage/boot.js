(() => {
  for (const name of ["chrome", "webkit", "ipc", "__TAURI_INTERNALS__", "RTCPeerConnection", "webkitRTCPeerConnection"]) {
    for (const owner of [Window.prototype, window]) {
      delete owner[name];
      Reflect.defineProperty(owner, name, { value: undefined, writable: false, configurable: false });
    }
  }
  const boot = ({ source, data, ports }) => {
    if (source !== window.parent || data?.type !== "boot" || typeof data.runtime !== "string" || ports.length !== 1) return;
    window.removeEventListener("message", boot);
    const [port] = ports;
    try {
      (0, eval)(data.runtime);
    } catch (error) {
      port.postMessage({ type: "failed", message: `Die Laufzeit der Szene startet nicht: ${error?.message ?? error}` });
      return;
    }
    window.postMessage({ type: "port" }, "*", [port]);
  };
  window.addEventListener("message", boot);
})();
