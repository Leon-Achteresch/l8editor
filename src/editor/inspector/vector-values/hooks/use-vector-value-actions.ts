import { useContext, useEffect, useRef, useState } from "react";
import { engineCall } from "../../../lib/engine";
import { errorMessage } from "@/lib/error-message";
import { VectorValueContext } from "../lib/vector-value-context";
import { vectorValueSnapshotSchema } from "../lib/vector-values";
import type { VectorValueActionsProps, VectorValueFeedback } from "../types/vector-values";

export function useVectorValueActions({ property, context, dirty }: VectorValueActionsProps) {
  const clipboard = useContext(VectorValueContext);
  const key = JSON.stringify([context.projectGeneration, context.comp, context.layer, context.time, property.uid, property.path, property.type]);
  const versionKey = JSON.stringify([property, context.busy, dirty]);
  const version = useRef({ key:versionKey });
  if (version.current.key !== versionKey) version.current = { key:versionKey };
  const requestVersion = version.current;
  const current = useRef({ key });
  if (current.current.key !== key) current.current = { key };
  const target = current.current;
  const latestSnapshot = useRef(clipboard?.snapshot);
  latestSnapshot.current = clipboard?.snapshot;
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const locked = useRef(false);
  const [pending, setPending] = useState(false);
  const [feedback, setFeedback] = useState<VectorValueFeedback | null>(null);
  const disabled = !clipboard || context.busy || dirty || pending;
  const snapshot = clipboard?.snapshot;
  const compatible = snapshot?.type === property.type;
  async function run(action: "copy" | "paste") {
    if (!clipboard || context.busy || dirty || locked.current || (action === "paste" && !compatible)) return;
    locked.current = true; setPending(true); setFeedback(null);
    const copied = snapshot;
    const isCurrent = () => mounted.current && current.current === target;
    let executing = false;
    try {
      const params = { comp:context.comp, layer:context.layer, prop:property.uid, time:context.time, timeBase:"comp", vectorValueOnly:true };
      const read = vectorValueSnapshotSchema.parse(await engineCall("prop.get", params));
      if (!isCurrent() || version.current !== requestVersion) return;
      if (read.comp !== context.comp || read.layer !== context.layer || read.uid !== property.uid || read.path !== property.path || read.type !== property.type || read.time !== context.time) throw new Error("Eigenschaft oder Abspielkopf ist nicht mehr aktuell.");
      if (action === "copy") {
        clipboard.setSnapshot(read);
        setFeedback({ target, error:false, message:`${read.type === "vec3" ? "XYZ" : "XY"} kopiert · vor Expressions.` });
        return;
      }
      if (!copied || latestSnapshot.current !== copied) return;
      if (read.animated && read.keyTime === null) throw new Error("Zum Einsetzen einen vorhandenen Keyframe am Abspielkopf wählen.");
      executing = true;
      const success = await context.execute("prop.set", { ...params, value:copied.value, expectedRevision:read.revision });
      if (!isCurrent()) return;
      setFeedback({ target, error:!success, message:success ? `Nur Werte eingesetzt. Keyframes und Expressions erhalten.${read.hasExpression || read.keyMuted ? " Expression oder stummer Keyframe kann die sichtbare Wirkung überlagern." : ""}` : "Werte konnten nicht eingesetzt werden." });
    } catch (cause) {
      if (isCurrent() && (executing || version.current === requestVersion)) setFeedback({ target, error:true, message:errorMessage(cause, "Wertkopie fehlgeschlagen.") });
    } finally { locked.current = false; setPending(false); }
  }
  return { available:Boolean(clipboard), snapshot, disabled, compatible, run, feedback:feedback?.target === target ? feedback : null };
}
