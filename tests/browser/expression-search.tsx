import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { z } from "zod";
import { MotionProvider } from "../../src/providers/motion-provider";
import { ExpressionSearchWorkspace } from "../../src/editor/expression-search/test/ExpressionSearchWorkspace";
import "../../src/App.css";
import "../../src/editor/workspace.css";

const hits = [
  { comp: 1, compName: "Intro", layer: 12, layerName: "Titel", prop: 24, path: "transform/opacity", name: "Opacity", enabled: true, excerpt: "time * 10 // Markenfarbe" },
  { comp: 2, compName: "Abspann · lange Kompositionsbezeichnung", layer: 19, layerName: "Titel · alternative Fassung", prop: 38, path: "effects/#2/slider", name: "Slider", enabled: false, excerpt: "// Markenfarbe aus der Quelle" },
];
Object.defineProperty(globalThis, "isTauri", { value: true, configurable: true });
Object.defineProperty(window, "__TAURI_INTERNALS__", { value: { invoke: async (command: string, args: Record<string, unknown>) => {
  if (command !== "l8engine_call" || args.command !== "expr.search") throw new Error("Nur synthetische Textsuche verfügbar.");
  const { query } = z.object({ query: z.string() }).parse(args.params);
  if (query === "Fehler") throw new Error("Synthetischer Lesefehler");
  const matches = hits.flatMap((hit) => {
    const start = hit.excerpt.toLowerCase().indexOf(query.toLowerCase());
    return start < 0 ? [] : [{ ...hit, line: 1, matchRange: [start, start + query.length] }];
  });
  return { revision: 42, query, total: matches.length, matches };
} }, configurable: true });
const root = document.getElementById("root");
if (!root) throw new Error("Fehlendes Testwurzelelement");
createRoot(root).render(<MotionProvider><QueryClientProvider client={new QueryClient()}><ExpressionSearchWorkspace /></QueryClientProvider></MotionProvider>);
