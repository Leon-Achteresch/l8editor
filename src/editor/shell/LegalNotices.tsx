import { BrandLogo } from "@/brand/BrandLogo";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useEffect, useState } from "react";
import { LEGAL_NOTICES_EVENT } from "./lib/legal-notices-event";
import { ThirdPartyLicenses } from "./ThirdPartyLicenses";
import license from "../../../src-tauri/engine/LICENSE-MIT?raw";
import apacheLicense from "../../../src-tauri/engine/LICENSE-APACHE?raw";
import notice from "../../../src-tauri/engine/NOTICE?raw";
import attribution from "../../../docs/third-party/engine-attribution.md?raw";

export function LegalNotices() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(LEGAL_NOTICES_EVENT, show);
    return () => window.removeEventListener(LEGAL_NOTICES_EVENT, show);
  }, []);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent size="lg" className="legal-notices">
      <DialogHeader>
        <BrandLogo />
        <DialogTitle>l8editor · Lizenzen und Quellen</DialogTitle>
        <DialogDescription>Die Bildverarbeitung basiert auf EffectCraft, Commit a926aa9182582b3f77966659faa0ef3fa90a81f8. L8 enthält Änderungen an Integration, Oberfläche und Produktnamen. Die ursprünglichen Rechte- und Asset-Hinweise folgen unverändert; die Asset-Liste dokumentiert den ursprünglichen Quellstand.</DialogDescription>
      </DialogHeader>
      <div>
      <MotionDisclosure defaultOpen title="EffectCraft-Lizenz (MIT)"><pre className="studio-code">{license}</pre></MotionDisclosure>
      <MotionDisclosure title="Alternative Lizenz (Apache-2.0)"><pre className="studio-code">{apacheLicense}</pre></MotionDisclosure>
      <MotionDisclosure title="Copyright und Drittanbieterhinweise"><pre className="studio-code">{notice}</pre></MotionDisclosure>
      <MotionDisclosure title="Herkunft und Lizenzen der ursprünglichen Assets"><pre className="studio-code">{attribution}</pre></MotionDisclosure>
      <MotionDisclosure lazy title="Bibliotheken (Rust und npm)"><ThirdPartyLicenses /></MotionDisclosure>
      </div>
    </DialogContent>
  </Dialog>;
}
