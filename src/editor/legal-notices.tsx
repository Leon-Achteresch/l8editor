import { useRef } from "react";
import license from "../../src-tauri/engine/LICENSE-MIT?raw";
import apacheLicense from "../../src-tauri/engine/LICENSE-APACHE?raw";
import notice from "../../src-tauri/engine/NOTICE?raw";
import attribution from "../../docs/third-party/engine-attribution.md?raw";

export function LegalNotices() {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <button className="legal-notices-button" onClick={() => dialog.current?.showModal()}>Lizenzen &amp; Quellen</button>
    <dialog className="legal-notices" ref={dialog} aria-labelledby="legal-title">
      <form method="dialog"><button autoFocus>Schließen</button></form>
      <h2 id="legal-title">L8 Editor · Lizenzen und Quellen</h2>
      <p>Die Rust-Engine basiert auf EffectCraft, Commit a926aa9182582b3f77966659faa0ef3fa90a81f8. L8 enthält Änderungen an Integration, Oberfläche und Produktnamen. Die ursprünglichen Rechte- und Asset-Hinweise folgen unverändert; die Asset-Liste dokumentiert den ursprünglichen Quellstand.</p>
      <details open><summary>Engine-Lizenz (MIT)</summary><pre>{license}</pre></details>
      <details><summary>Alternative Engine-Lizenz (Apache-2.0)</summary><pre>{apacheLicense}</pre></details>
      <details><summary>Copyright und Drittanbieterhinweise</summary><pre>{notice}</pre></details>
      <details><summary>Herkunft und Lizenzen der ursprünglichen Assets</summary><pre>{attribution}</pre></details>
    </dialog>
  </>;
}
