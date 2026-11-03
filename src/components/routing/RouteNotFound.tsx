import { Link } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./route-state.css";

export function RouteNotFound() {
  return (
    <section className="route-state" aria-labelledby="route-not-found-title">
      <h1 id="route-not-found-title">Seite nicht gefunden</h1>
      <Button asChild variant="secondary"><Link to="/"><ArrowLeft aria-hidden="true" />Zum Editor</Link></Button>
    </section>
  );
}
