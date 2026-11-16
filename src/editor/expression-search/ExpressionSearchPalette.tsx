import { CommandPalette } from "@/components/motion/command-palette";
import { useExpressionSearch } from "./hooks/use-expression-search";
import type { ExpressionSearchProps } from "./types/expression-search";
import "./expression-search.css";

export function ExpressionSearchPalette(props: ExpressionSearchProps) {
  const search = useExpressionSearch(props);
  return <CommandPalette className="expression-search-palette" open={props.open} onOpenChange={props.onOpenChange} shortcut="" label="Expressions durchsuchen"
    placeholder="Expressiontext suchen …" query={search.query} onQueryChange={search.setQuery} filterItems={false} closeOnSelect={false}
    status={search.status} emptyMessage={search.emptyMessage} items={search.hits.map((hit) => ({
      id: `${hit.comp}:${hit.layer}:${hit.prop}`, group: `${hit.compName} · #${hit.comp}`, label: `${hit.layerName} · ${hit.path}`,
      badge: hit.enabled ? undefined : "Deaktiviert", reason: search.disabled ? "Editor beschäftigt" : hit.excerpt, disabled: search.disabled,
      onSelect: () => { void search.navigate(hit); },
    }))} />;
}
