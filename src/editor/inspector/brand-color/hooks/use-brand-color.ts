import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/error-message";
import { requireSavedPropertyDrafts } from "../../../keyframes/loop/lib/pending-property-draft";
import { NEW_BRAND_ROLE, newBrandChoice, readBrandPlan, readBrandRoles, roleKey } from "../lib/brand-color";
import type { BrandChoice, BrandColorFormProps, BrandPlan } from "../types/brand-color";

export function useBrandColor({ context, property, dirty, onApplying, onClose }: BrandColorFormProps) {
  const client = useQueryClient();
  const target = { comp: context.comp, layer: context.layer, prop: property.uid };
  const scope = [context.projectGeneration, context.revision, target];
  const roles = useQuery({
    queryKey: ["brand-roles", ...scope],
    queryFn: () => readBrandRoles(target),
    gcTime: 0, staleTime: 0, retry: false, refetchOnWindowFocus: false,
  });
  const [selection, setSelection] = useState("");
  const [name, setName] = useState("");
  const [hex, setHex] = useState("");
  const [plan, setPlan] = useState<BrandPlan | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const locked = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const existing = roles.data?.roles.find((role) => roleKey(role.id) === selection);
  const choice: BrandChoice | null = selection === NEW_BRAND_ROLE
    ? newBrandChoice(name, hex)
    : existing ? { kind: "existing", role: existing.id } : null;
  const disabled = dirty || context.busy || pending;
  const change = (set: (value: string) => void) => (value: string) => {
    if (locked.current) return;
    set(value);
    setPlan(null);
    setFailure(null);
  };

  async function run() {
    if (disabled || locked.current || !choice) return;
    locked.current = true;
    setPending(true);
    setFailure(null);
    if (plan) onApplying(true);
    let applied = false;
    try {
      requireSavedPropertyDrafts();
      if (plan) {
        const ok = await context.execute("color.bindRole", { expectedPlan: plan, confirmBinding: true });
        if (!mounted.current) return;
        if (!ok) throw new Error("Die Farbe konnte nicht verknüpft werden. Prüfe die Rollenwahl erneut.");
        applied = true;
        onApplying(false);
        onClose();
      } else {
        const result = await client.fetchQuery({
          queryKey: ["brand-plan", ...scope, choice], queryFn: () => readBrandPlan(target, choice),
          staleTime: 0, gcTime: 0, retry: false,
        });
        if (mounted.current) setPlan(result);
      }
    } catch (cause) {
      if (mounted.current) {
        setPlan(null);
        setFailure(errorMessage(cause, "Die Rollenwahl konnte nicht geprüft werden."));
      }
    } finally {
      if (!applied) locked.current = false;
      if (mounted.current && !applied) {
        setPending(false);
        if (plan) onApplying(false);
      }
    }
  }

  return {
    roles, selection, name, hex, choice, plan, pending, disabled, failure, run,
    select: change(setSelection), changeName: change(setName), changeHex: change(setHex),
  };
}
