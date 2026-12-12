import { BrandLogo } from "@/brand/BrandLogo";
import { MotionDisclosure } from "@/components/interaction/MotionDisclosure";
import { m } from "motion/react";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { LEGAL_NOTICES_EVENT } from "./lib/legal-notices-event";
import { ThirdPartyLicenses } from "./ThirdPartyLicenses";
import license from "../../../src-tauri/engine/LICENSE-MIT?raw";
import apacheLicense from "../../../src-tauri/engine/LICENSE-APACHE?raw";
import notice from "../../../src-tauri/engine/NOTICE?raw";
import attribution from "../../../docs/third-party/engine-attribution.md?raw";

export function LegalNotices() {
  const [open, setOpen] = useState(false);
  const { duration, reducedMotion } = useMotionFeedback();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const show = () => { dialog.current?.showModal(); setOpen(true); };
    window.addEventListener(LEGAL_NOTICES_EVENT, show);
    return () => window.removeEventListener(LEGAL_NOTICES_EVENT, show);
  }, []);
  return <m.dialog initial={false} animate={{ opacity: open ? 1 : 0, y: reducedMotion || open ? 0 : 6 }} transition={{ duration }} onClose={() => setOpen(false)} className="legal-notices" ref={dialog} aria-labelledby="legal-title">
      <form method="dialog"><Button type="submit" variant="secondary" autoFocus>Schließen</Button></form>
      <BrandLogo />
      <h2 id="legal-title">l8editor · Lizenzen und Quellen</h2>
      <p>Die Bildverarbeitung basiert auf EffectCraft, Commit a926aa9182582b3f77966659faa0ef3fa90a81f8. L8 enthält Änderungen an Integration, Oberfläche und Produktnamen. Die ursprünglichen Rechte- und Asset-Hinweise folgen unverändert; die Asset-Liste dokumentiert den ursprünglichen Quellstand.</p>
      <MotionDisclosure defaultOpen title="EffectCraft-Lizenz (MIT)"><pre>{license}</pre></MotionDisclosure>
      <MotionDisclosure title="Alternative Lizenz (Apache-2.0)"><pre>{apacheLicense}</pre></MotionDisclosure>
      <MotionDisclosure title="Copyright und Drittanbieterhinweise"><pre>{notice}</pre></MotionDisclosure>
      <MotionDisclosure title="Herkunft und Lizenzen der ursprünglichen Assets"><pre>{attribution}</pre></MotionDisclosure>
      <MotionDisclosure lazy title="Bibliotheken (Rust und npm)"><ThirdPartyLicenses /></MotionDisclosure>
    </m.dialog>;
}
