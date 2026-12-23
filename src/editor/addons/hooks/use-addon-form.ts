import { useRef, useState } from "react";
import { addonPlace, isNewAddon } from "../lib/addon-catalog";
import { missingFields } from "../lib/addon-fields";
import type { AddonFormProps } from "../types/addons";

export function useAddonForm({ addon, target, state, busy, execute, onClose }: AddonFormProps) {
  const [values, setValues] = useState(state.values);
  const [extend, setExtend] = useState(true);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const locked = useRef(false);
  const isNew = isNewAddon(target);
  const missing = missingFields(addon.fields, values);

  function change(id: string, value: unknown) {
    setFailed(false);
    setValues((current) => ({ ...current, [id]: value }));
  }

  async function apply(shown: number | undefined) {
    if (locked.current || busy || missing.length > 0) return;
    locked.current = true;
    setPending(true);
    setFailed(false);
    const params = { values, extend };
    const done = isNew ? await execute("addon.create", { id: addon.id, ...params }) : await execute("addon.update", { ...addonPlace(target), ...params });
    locked.current = false;
    setPending(false);
    if (!done) return setFailed(true);
    onClose();
    if (shown !== undefined) await execute("time.set", { time: shown });
  }

  return { values, change, extend, setExtend, pending, failed, missing, isNew, apply };
}
