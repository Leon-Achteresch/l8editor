import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { ThirdPartyLicenses } from "./ThirdPartyLicenses";
import license from "../../../src-tauri/engine/LICENSE-MIT?raw";
import apacheLicense from "../../../src-tauri/engine/LICENSE-APACHE?raw";
import notice from "../../../src-tauri/engine/NOTICE?raw";
import attribution from "../../../docs/third-party/engine-attribution.md?raw";

export function LegalTexts() {
  return <div>
    <MotionDisclosure defaultOpen title="EffectCraft-Lizenz (MIT)"><pre className="studio-code">{license}</pre></MotionDisclosure>
    <MotionDisclosure title="Alternative Lizenz (Apache-2.0)"><pre className="studio-code">{apacheLicense}</pre></MotionDisclosure>
    <MotionDisclosure title="Copyright und Drittanbieterhinweise"><pre className="studio-code">{notice}</pre></MotionDisclosure>
    <MotionDisclosure title="Herkunft und Lizenzen der ursprünglichen Assets"><pre className="studio-code">{attribution}</pre></MotionDisclosure>
    <MotionDisclosure lazy title="Bibliotheken (Rust und npm)"><ThirdPartyLicenses /></MotionDisclosure>
  </div>;
}
