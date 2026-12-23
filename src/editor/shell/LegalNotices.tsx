import { BrandLogo } from "@/brand/BrandLogo";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PanelBoundary } from "@/features/errors/panel-boundary";
import { Spinner } from "@/components/ui/spinner";
import { lazy, Suspense, useEffect, useState } from "react";
import { LEGAL_NOTICES_EVENT } from "./lib/legal-notices-event";

const LazyLegalTexts = lazy(() => import("./LegalTexts").then(({ LegalTexts }) => ({ default: LegalTexts })));

export function LegalNotices() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(LEGAL_NOTICES_EVENT, show);
    return () => window.removeEventListener(LEGAL_NOTICES_EVENT, show);
  }, []);
  return <Dialog open={open} onOpenChange={setOpen}>
    <DialogContent size="lg">
      <DialogHeader>
        <BrandLogo />
        <DialogTitle>l8editor · Lizenzen und Quellen</DialogTitle>
        <DialogDescription>Die Bildverarbeitung basiert auf EffectCraft, Commit a926aa9182582b3f77966659faa0ef3fa90a81f8. L8 enthält Änderungen an Integration, Oberfläche und Produktnamen. Die ursprünglichen Rechte- und Asset-Hinweise folgen unverändert; die Asset-Liste dokumentiert den ursprünglichen Quellstand.</DialogDescription>
      </DialogHeader>
      <PanelBoundary name="Lizenztexte" report="none"><Suspense fallback={<p role="status"><Spinner aria-hidden="true" />Wird geladen …</p>}><LazyLegalTexts /></Suspense></PanelBoundary>
    </DialogContent>
  </Dialog>;
}
