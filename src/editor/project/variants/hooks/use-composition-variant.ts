import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { errorMessage } from "@/lib/error-message";
import { engineCall } from "../../../lib/engine";
import { connectedSubcomps, variantTreeSchema } from "../lib/composition-variant";
import type { CompositionVariantDialogProps } from "../types/composition-variant";

export function useCompositionVariant(props: CompositionVariantDialogProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const query = useQuery({
    queryKey: ["composition-variant", props.generation, props.revision, props.root],
    queryFn: async () => {
      try {
        const parsed = variantTreeSchema.safeParse(await engineCall("project.variantTree", { root: props.root }));
        if (!parsed.success) throw new Error("Unterkompositionsbaum ist unvollständig oder ungültig.");
        const tree = parsed.data;
        if (tree.root !== props.root || tree.nodes.find(node => node.id === tree.root)?.name !== props.name)
          throw new Error("Quellkomposition wurde geändert. Neu auswählen.");
        return tree;
      } catch (cause) {
        throw new Error(errorMessage(cause, "Quellen konnten nicht gelesen werden."));
      }
    },
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false,
  });
  const tree = query.data;
  const disabled = props.busy || pending || query.isFetching || query.isError;
  const allSelected = Boolean(tree && tree.nodes.length > 1 && selected.length === tree.nodes.length - 1);
  const toggleAll = () => {
    if (!tree || disabled) return;
    setSelected(allSelected ? [] : tree.nodes.filter(node => node.id !== tree.root).map(node => node.id));
    setConfirmed(false);
    setError(null);
  };
  const toggle = (id: number, checked: boolean) => {
    if (!tree || disabled) return;
    setSelected(current => connectedSubcomps(tree, checked ? [...current, id] : current.filter(value => value !== id)));
    setConfirmed(false); setError(null);
  };
  const apply = async () => {
    if (!tree || !confirmed || disabled || locked.current) return;
    locked.current = true; setPending(true); setConfirmed(false); setError(null);
    try {
      const success = await props.execute("project.duplicate", { variant: {
        root: tree.root, subcomps: selected, expectedRevision: tree.revision, confirm: true,
      } });
      if (!mounted.current) return;
      if (success) props.onClose();
      else { setError("Variante nicht erstellt. Quellen erneut prüfen."); void query.refetch(); }
    } catch (cause) {
      if (mounted.current) { setError(errorMessage(cause, "Variante konnte nicht erstellt werden.")); void query.refetch(); }
    } finally {
      locked.current = false;
      if (mounted.current) { setPending(false); setSelected([]); }
    }
  };
  return { query, tree, selected, allSelected, confirmed, setConfirmed, disabled, pending, error, toggle, toggleAll, apply };
}
