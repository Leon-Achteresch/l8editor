import { Search } from "lucide-react";
import { m } from "motion/react";
import { Illustration } from "@/components/illustration/Illustration";
import { StudioSelect } from "@/components/interaction/StudioSelect";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useMotionFeedback } from "@/hooks/use-motion-feedback";
import { AddonCard } from "./AddonCard";
import { useAddonLibrary } from "./hooks/use-addon-library";
import type { AddonsPanelProps } from "./types/addons";
import "./addons.css";

export function AddonsPanel({ active, onOpen }: AddonsPanelProps) {
  const { reveal } = useMotionFeedback();
  const library = useAddonLibrary(active);
  const { query, visible } = library;
  return <m.section {...reveal} className="addons-panel" aria-label="Add-ons">
    <div className="addons-find">
      <label className="addons-search"><Search size={13} aria-hidden="true" /><Input data-studio-control="field" aria-label="Add-ons suchen" placeholder="Suchen …" value={library.search} onChange={(event) => library.setSearch(event.target.value)} /></label>
      <StudioSelect aria-label="Kategorie" value={library.category} onValueChange={library.setCategory} options={[{ value: "", label: "Alle Kategorien" }, ...library.categories.map((category) => ({ value: category, label: category }))]} />
    </div>
    <div className="addons-results">
      {query.isLoading && <p role="status" className="studio-note">Add-ons werden geladen …</p>}
      {query.isError && <div role="alert" className="addons-empty"><p>{query.error.message}</p><Button variant="outline" size="sm" onClick={() => void query.refetch()}>Erneut laden</Button></div>}
      {query.isSuccess && visible.length === 0 && <div className="addons-empty"><Illustration name="search" size={96} /><p>Kein Add-on gefunden.</p><Button variant="ghost" size="sm" onClick={library.reset}>Alle anzeigen</Button></div>}
      <ul>{visible.map((addon) => <AddonCard key={addon.id} addon={addon} onOpen={onOpen} />)}</ul>
    </div>
  </m.section>;
}
