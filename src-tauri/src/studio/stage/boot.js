(() => {
  const bridge = window.webkit && Object.getPrototypeOf(window.webkit);
  for (const name of bridge ? Reflect.ownKeys(bridge) : []) {
    if (name !== "constructor") Reflect.defineProperty(bridge, name, { value: undefined, writable: false, configurable: false });
  }
  for (const name of ["chrome", "webkit", "ipc", "__TAURI_INTERNALS__", "RTCPeerConnection", "webkitRTCPeerConnection"]) {
    for (const owner of [Window.prototype, window]) {
      delete owner[name];
      Reflect.defineProperty(owner, name, { value: undefined, writable: false, configurable: false });
    }
  }
  const refuseLinks = (owner, name, forbidden) => {
    const known = owner && Object.getOwnPropertyDescriptor(owner, name);
    const slot = known?.set ? "set" : "value";
    const original = known?.[slot];
    if (typeof original !== "function") return;
    const guarded = function (...parts) {
      if (parts.some((part) => forbidden.test(String(part)))) throw new Error("<link> geht in Szenen nicht. Schriften über das Feld fonts, Bilder über media anfordern.");
      return Reflect.apply(original, this, parts);
    };
    Reflect.defineProperty(owner, name, { ...known, [slot]: guarded, configurable: false, ...(slot === "value" && { writable: false }) });
  };
  const linkName = /^(?:.*:)?link$/i;
  const linkMarkup = /<(?:[\w-]+:)?link\b/i;
  for (const name of ["createElement", "createElementNS"]) refuseLinks(Document.prototype, name, linkName);
  for (const [owner, names] of [
    [Document.prototype, ["write", "writeln"]],
    [Element.prototype, ["innerHTML", "outerHTML", "insertAdjacentHTML", "setHTMLUnsafe", "setAttribute", "setAttributeNS"]],
    [ShadowRoot.prototype, ["innerHTML", "setHTMLUnsafe"]],
    [HTMLIFrameElement.prototype, ["srcdoc"]],
    [Range.prototype, ["createContextualFragment"]],
    [DOMParser.prototype, ["parseFromString"]],
  ]) names.forEach((name) => refuseLinks(owner, name, linkMarkup));
  for (const name of ["rel", "href", "as", "imageSrcset"]) refuseLinks(HTMLLinkElement.prototype, name, /^/);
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
