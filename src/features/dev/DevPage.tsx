import { Link } from "@tanstack/react-router";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TooltipExperiment } from "./TooltipExperiment";
import { tooltipVariants } from "./lib/tooltip-variants";
import "./dev-page.css";

export function DevPage() {
  return <section className="dev-page" aria-labelledby="dev-title">
    <header className="dev-header"><div><p className="dev-eyebrow">L8 / DESIGN LAB</p><h1 id="dev-title">Kleine Details. Große Wirkung.</h1><p>Designs ausprobieren, bevor sie Teil des Editors werden.</p></div><Link to="/">Zum Editor ↗</Link></header>
    <Tabs defaultValue="tooltips" className="dev-categories">
      <TabsList variant="line" aria-label="Design-Bereiche"><TabsTrigger value="tooltips">Tooltips <span className="dev-count">04</span></TabsTrigger></TabsList>
      <TabsContent value="tooltips">
        <div className="dev-section-heading"><div><p className="dev-eyebrow">EXPERIMENT 01</p><h2>Der richtige Hinweis im richtigen Moment.</h2></div><span>Vier Varianten · eine Aktion</span></div>
        <Tabs defaultValue="compact" className="dev-variants">
          <TabsList aria-label="Tooltip-Varianten">{tooltipVariants.map((variant, index) => <TabsTrigger key={variant.id} value={variant.id}><span className="dev-tab-number">0{index + 1}</span>{variant.name}</TabsTrigger>)}</TabsList>
          {tooltipVariants.map((variant) => <TabsContent key={variant.id} value={variant.id}><TooltipExperiment variant={variant} /></TabsContent>)}
        </Tabs>
      </TabsContent>
    </Tabs>
    <footer className="dev-footer"><span>Experimentierfläche</span><span>Tooltips verwenden das bestehende Radix-Verhalten.</span></footer>
  </section>;
}
