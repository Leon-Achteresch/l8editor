import { Monitor } from "lucide-react";
import { useDesktopInfo } from "@/features/desktop/hooks/use-desktop-info";

export function RuntimeStatus() {
  const { data: info, isPending, isError } = useDesktopInfo();
  return <section className="health-runtime" aria-labelledby="health-runtime-title">
    <div className="health-section-heading"><span className="health-service-icon"><Monitor size={20} aria-hidden="true" /></span><div><span className="settings-eyebrow">UMGEBUNG</span><h2 id="health-runtime-title">Deine App</h2></div></div>
    {isPending ? <p role="status" className="health-description">App-Informationen werden geladen …</p> : isError ? <p role="alert" className="health-description">App-Informationen konnten nicht geladen werden.</p> : <dl className="health-facts">
      <div><dt>Laufzeit</dt><dd>{info ? "Desktop-App" : "Browser"}</dd></div>
      {info && <><div><dt>Version</dt><dd>v{info.version}</dd></div><div><dt>Plattform</dt><dd>{info.platform} · {info.arch}</dd></div></>}
    </dl>}
  </section>;
}
